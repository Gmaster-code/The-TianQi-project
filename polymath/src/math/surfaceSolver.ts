import type {
  Axis4DConfig,
  AxisConfig,
  KeyframeState,
  Section4D,
  SolverConfig,
} from '../types/polymath';

export const clamp = (v: number, a: number, b: number): number =>
  Math.max(a, Math.min(b, v));

interface SourceNode {
  x: number;
  y: number;
  z: number;
  isControl: boolean;
}

function collectSources(
  frame: KeyframeState,
  nx: number,
  ny: number
): {
  sources: SourceNode[];
  controlMap: Map<number, number>;
  fixed: Uint8Array;
  hasBorder: boolean;
} {
  const size = nx * ny;
  const fixed = new Uint8Array(size);
  const controlMap = new Map<number, number>();
  const controlCoords: Array<{ x: number; y: number; z: number; idx: number }> = [];

  for (const p of frame.points) {
    const px = clamp(Math.round(p.x), 0, nx - 1);
    const py = clamp(Math.round(p.y), 0, ny - 1);
    const idx = py * nx + px;
    controlMap.set(idx, p.z);
    fixed[idx] = 1;
  }

  for (const [idx, z] of controlMap) {
    const px = idx % nx;
    const py = Math.floor(idx / nx);
    controlCoords.push({ x: px, y: py, z, idx });
  }

  const sources: SourceNode[] = controlCoords.map((c) => ({
    x: c.x,
    y: c.y,
    z: c.z,
    isControl: true,
  }));

  const hasBorder = frame.border !== null && Number.isFinite(frame.border);
  if (hasBorder && frame.border !== null) {
    const per: Array<[number, number]> = [];
    for (let x = 0; x < nx; x++) {
      per.push([x, 0]);
      per.push([x, ny - 1]);
    }
    for (let y = 1; y < ny - 1; y++) {
      per.push([0, y]);
      per.push([nx - 1, y]);
    }
    const maxBorderSamples = 48;
    const stride = Math.max(1, Math.ceil(per.length / maxBorderSamples));
    const seen = new Set<number>(controlMap.keys());
    for (let k = 0; k < per.length; k++) {
      const [bx, by] = per[k];
      const isCorner =
        (bx === 0 || bx === nx - 1) && (by === 0 || by === ny - 1);
      if (k % stride !== 0 && !isCorner) continue;
      const idx = by * nx + bx;
      if (seen.has(idx)) continue;
      seen.add(idx);
      sources.push({ x: bx, y: by, z: frame.border, isControl: false });
    }
    for (let x = 0; x < nx; x++) {
      fixed[x] = 1;
      fixed[(ny - 1) * nx + x] = 1;
    }
    for (let y = 0; y < ny; y++) {
      fixed[y * nx] = 1;
      fixed[y * nx + (nx - 1)] = 1;
    }
  }

  return { sources, controlMap, fixed, hasBorder };
}

/**
 * Solves dense linear system A * x = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A: Float64Array, b: Float64Array, n: number): Float64Array {
  const M = new Float64Array(A);
  const rhs = new Float64Array(b);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxVal = Math.abs(M[col * n + col]);
    for (let row = col + 1; row < n; row++) {
      const v = Math.abs(M[row * n + col]);
      if (v > maxVal) {
        maxVal = v;
        pivotRow = row;
      }
    }
    if (pivotRow !== col) {
      for (let k = col; k < n; k++) {
        const tmp = M[col * n + k];
        M[col * n + k] = M[pivotRow * n + k];
        M[pivotRow * n + k] = tmp;
      }
      const tmpB = rhs[col];
      rhs[col] = rhs[pivotRow];
      rhs[pivotRow] = tmpB;
    }

    const diag = M[col * n + col];
    if (Math.abs(diag) < 1e-12) continue;

    for (let row = col + 1; row < n; row++) {
      const factor = M[row * n + col] / diag;
      if (factor === 0) continue;
      for (let k = col; k < n; k++) {
        M[row * n + k] -= factor * M[col * n + k];
      }
      rhs[row] -= factor * rhs[col];
    }
  }

  const sol = new Float64Array(n);
  for (let row = n - 1; row >= 0; row--) {
    let sum = rhs[row];
    for (let k = row + 1; k < n; k++) {
      sum -= M[row * n + k] * sol[k];
    }
    const diag = M[row * n + row];
    sol[row] = Math.abs(diag) < 1e-12 ? 0 : sum / diag;
  }
  return sol;
}

/**
 * Radial Basis Function interpolation (Multiquadric or Smooth Curvature TPS)
 * augmented with an affine plane (1, x, y).
 * Because the kernel has finite bounded curvature at r = 0, isolated peaks
 * curve smoothly into rounded domes/crests instead of forming sharp cones.
 */
function evaluateRBFSurface(
  sources: SourceNode[],
  nx: number,
  ny: number,
  method: 'rbf_multiquadric' | 'rbf_tps',
  peakCurvature: number
): Float64Array {
  const size = nx * ny;
  const out = new Float64Array(size);
  const m = sources.length;
  if (m === 0) return out;
  if (m === 1) {
    out.fill(sources[0].z);
    return out;
  }

  const scaleX = Math.max(1, nx - 1);
  const scaleY = Math.max(1, ny - 1);
  const u = new Float64Array(m);
  const v = new Float64Array(m);
  for (let i = 0; i < m; i++) {
    u[i] = sources[i].x / scaleX;
    v[i] = sources[i].y / scaleY;
  }

  // Normalized curvature radius c: larger peakCurvature => broader curved crests
  const c = clamp(peakCurvature, 0.25, 12) * 0.055;
  const c2 = c * c;

  const phi = (dx: number, dy: number): number => {
    const r2 = dx * dx + dy * dy;
    if (method === 'rbf_multiquadric') {
      // Negative multiquadric is conditionally positive definite of order 1
      return -Math.sqrt(r2 + c2);
    }
    // Smooth regularized Thin-Plate Spline (no log singularity at r=0)
    const rc2 = r2 + c2 * 0.35;
    return rc2 * Math.log(Math.sqrt(rc2) + 1e-12);
  };

  const dim = m + 3;
  const A = new Float64Array(dim * dim);
  const b = new Float64Array(dim);

  for (let i = 0; i < m; i++) {
    b[i] = sources[i].z;
    for (let j = i; j < m; j++) {
      const val = phi(u[i] - u[j], v[i] - v[j]);
      A[i * dim + j] = val;
      A[j * dim + i] = val;
    }
    // Tiny diagonal stabilization prevents rank deficiency on collinear setups
    // while keeping control-point accuracy within < 1e-5
    A[i * dim + i] += 1e-8;

    A[i * dim + m] = 1;
    A[i * dim + m + 1] = u[i];
    A[i * dim + m + 2] = v[i];

    A[m * dim + i] = 1;
    A[(m + 1) * dim + i] = u[i];
    A[(m + 2) * dim + i] = v[i];
  }

  // Regularize affine block slightly for degenerate < 3 non-collinear points
  A[m * dim + m] = 1e-9;
  A[(m + 1) * dim + (m + 1)] = 1e-9;
  A[(m + 2) * dim + (m + 2)] = 1e-9;

  const weights = solveLinearSystem(A, b, dim);
  const a0 = weights[m];
  const a1 = weights[m + 1];
  const a2 = weights[m + 2];

  for (let y = 0; y < ny; y++) {
    const vy = y / scaleY;
    for (let x = 0; x < nx; x++) {
      const ux = x / scaleX;
      let val = a0 + a1 * ux + a2 * vy;
      for (let i = 0; i < m; i++) {
        val += weights[i] * phi(ux - u[i], vy - v[i]);
      }
      out[y * nx + x] = val;
    }
  }
  return out;
}

function evaluateIDWSurface(
  sources: SourceNode[],
  controlMap: Map<number, number>,
  fixed: Uint8Array,
  border: number | null,
  hasBorder: boolean,
  nx: number,
  ny: number,
  solver: SolverConfig
): Float64Array {
  const size = nx * ny;
  const z = new Float64Array(size);
  const n = sources.length;
  if (n === 0) return z;

  const power = clamp(solver.idwPower, 1.2, 6);
  const halfPower = power * 0.5;
  // Softening epsilon^2 curves peaks instead of forming sharp needle cones
  const eps = clamp(solver.peakCurvature, 0.25, 12) * 0.9;
  const eps2 = eps * eps;

  for (let y = 0; y < ny; y++) {
    for (let x = 0; x < nx; x++) {
      const i = y * nx + x;
      const ctrlVal = controlMap.get(i);
      if (ctrlVal !== undefined) {
        z[i] = ctrlVal;
        continue;
      }
      if (hasBorder && border !== null && (x === 0 || y === 0 || x === nx - 1 || y === ny - 1)) {
        z[i] = border;
        continue;
      }
      let sum = 0;
      let wSum = 0;
      for (let k = 0; k < n; k++) {
        const dx = x - sources[k].x;
        const dy = y - sources[k].y;
        const d2 = dx * dx + dy * dy + eps2;
        const w = Math.pow(d2, -halfPower);
        sum += w * sources[k].z;
        wSum += w;
      }
      z[i] = wSum > 0 ? sum / wSum : 0;
    }
  }
  return z;
}

function applyConstrainedLaplacian(
  z: Float64Array,
  fixed: Uint8Array,
  controlMap: Map<number, number>,
  nx: number,
  ny: number,
  iterations: number
): void {
  if (iterations <= 0) return;
  const next = new Float64Array(z.length);
  for (let it = 0; it < iterations; it++) {
    next.set(z);
    for (let y = 1; y < ny - 1; y++) {
      for (let x = 1; x < nx - 1; x++) {
        const i = y * nx + x;
        if (fixed[i]) continue;
        next[i] =
          (z[i - 1] + z[i + 1] + z[i - nx] + z[i + nx] + 4 * z[i]) * 0.125;
      }
    }
    z.set(next);
    for (const [i, val] of controlMap) {
      z[i] = val;
    }
  }
}

const spatialCache = new Map<string, Float64Array>();

export function clearSurfaceCache(): void {
  spatialCache.clear();
}

export function computeSpatialSurface(
  frame: KeyframeState,
  nx: number,
  ny: number,
  solver: SolverConfig
): Float64Array {
  const ptsKey = frame.points
    .map((p) => `${Math.round(p.x)},${Math.round(p.y)},${p.z}`)
    .join(';');
  const key = `${nx}x${ny}|${solver.method}|${solver.smoothIterations}|${solver.peakCurvature}|${solver.idwPower}|${frame.border ?? 'n'}|${ptsKey}`;
  const cached = spatialCache.get(key);
  if (cached) return cached;

  const { sources, controlMap, fixed, hasBorder } = collectSources(frame, nx, ny);
  let z: Float64Array;

  if (sources.length === 0) {
    z = new Float64Array(nx * ny);
  } else if (solver.method === 'rbf_multiquadric' || solver.method === 'rbf_tps') {
    z = evaluateRBFSurface(
      sources,
      nx,
      ny,
      solver.method,
      solver.peakCurvature
    );
    if (hasBorder && frame.border !== null) {
      for (let x = 0; x < nx; x++) {
        z[x] = frame.border;
        z[(ny - 1) * nx + x] = frame.border;
      }
      for (let y = 0; y < ny; y++) {
        z[y * nx] = frame.border;
        z[y * nx + (nx - 1)] = frame.border;
      }
    }
    for (const [i, val] of controlMap) {
      z[i] = val;
    }
    applyConstrainedLaplacian(
      z,
      fixed,
      controlMap,
      nx,
      ny,
      solver.smoothIterations
    );
  } else {
    z = evaluateIDWSurface(
      sources,
      controlMap,
      fixed,
      frame.border,
      hasBorder,
      nx,
      ny,
      solver
    );
    applyConstrainedLaplacian(
      z,
      fixed,
      controlMap,
      nx,
      ny,
      solver.smoothIterations
    );
  }

  if (spatialCache.size > 160) {
    const firstKey = spatialCache.keys().next().value;
    if (firstKey !== undefined) spatialCache.delete(firstKey);
  }
  spatialCache.set(key, z);
  return z;
}

export function getCyclicPeriod(axis: AxisConfig, sortedFrames: KeyframeState[]): number {
  const span = Math.max(1e-6, axis.max - axis.min);
  const step = axis.step > 0 ? axis.step : 1;
  if (sortedFrames.length === 0) return span + step;
  const firstT = sortedFrames[0].t;
  const lastT = sortedFrames[sortedFrames.length - 1].t;
  // If axis ends before wrapping back (like 0..23h with step 1 -> period 24),
  // add step so lastT -> firstT + period is positive.
  const rawPeriod = span + step;
  if (rawPeriod > lastT - firstT + 1e-6) return rawPeriod;
  return lastT - firstT + step;
}

/**
 * Evaluates a timeline of KeyframeStates at continuous coordinate t.
 * Supports both Cyclic (looped) and Non-Cyclic (open endpoint) modes.
 */
export function evalTimelineSurface(
  frames: KeyframeState[],
  t: number,
  axis: AxisConfig,
  nx: number,
  ny: number,
  solver: SolverConfig
): Float64Array {
  if (frames.length === 0) return new Float64Array(nx * ny);
  const fs = [...frames].sort((a, b) => a.t - b.t);
  if (fs.length === 1) {
    return computeSpatialSurface(fs[0], nx, ny, solver);
  }

  if (!axis.cyclic) {
    // Non-cyclic (open interval): clamp outside endpoints, smooth Hermite inside
    if (t <= fs[0].t + 1e-9) return computeSpatialSurface(fs[0], nx, ny, solver);
    if (t >= fs[fs.length - 1].t - 1e-9) {
      return computeSpatialSurface(fs[fs.length - 1], nx, ny, solver);
    }

    let idxA = 0;
    for (let i = 0; i < fs.length - 1; i++) {
      if (t >= fs[i].t && t <= fs[i + 1].t) {
        idxA = i;
        break;
      }
    }
    const idxB = idxA + 1;
    const fA = fs[idxA];
    const fB = fs[idxB];
    const h = Math.max(1e-9, fB.t - fA.t);
    const u = clamp((t - fA.t) / h, 0, 1);

    const A = computeSpatialSurface(fA, nx, ny, solver);
    if (u < 1e-9) return A;
    const B = computeSpatialSurface(fB, nx, ny, solver);
    if (u > 1 - 1e-9) return B;

    const hasPrev = idxA > 0;
    const hasNext = idxB < fs.length - 1;
    const P = hasPrev ? computeSpatialSurface(fs[idxA - 1], nx, ny, solver) : A;
    const Q = hasNext ? computeSpatialSurface(fs[idxB + 1], nx, ny, solver) : B;

    const hp = hasPrev ? Math.max(1e-9, fA.t - fs[idxA - 1].t) : h;
    const hn = hasNext ? Math.max(1e-9, fs[idxB + 1].t - fB.t) : h;

    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;

    const out = new Float64Array(nx * ny);
    for (let i = 0; i < out.length; i++) {
      const m0 = hasPrev ? ((B[i] - P[i]) / (hp + h)) * h : B[i] - A[i];
      const m1 = hasNext ? ((Q[i] - A[i]) / (h + hn)) * h : B[i] - A[i];
      out[i] = h00 * A[i] + h10 * m0 + h01 * B[i] + h11 * m1;
    }
    return out;
  }

  // Cyclic mode: wrap continuously over period P
  const P = getCyclicPeriod(axis, fs);
  const tNorm =
    fs[0].t + ((((t - fs[0].t) % P) + P) % P);

  let idxA = fs.length - 1;
  let ta = fs[fs.length - 1].t;
  let tb = fs[0].t + P;
  for (let i = 0; i < fs.length - 1; i++) {
    if (tNorm >= fs[i].t && tNorm <= fs[i + 1].t) {
      idxA = i;
      ta = fs[i].t;
      tb = fs[i + 1].t;
      break;
    }
  }
  const idxB = (idxA + 1) % fs.length;
  const fA = fs[idxA];
  const fB = fs[idxB];
  const h = Math.max(1e-9, tb - ta);
  const u = clamp((tNorm - ta) / h, 0, 1);

  const A = computeSpatialSurface(fA, nx, ny, solver);
  if (u < 1e-9) return A;
  const B = computeSpatialSurface(fB, nx, ny, solver);
  if (u > 1 - 1e-9) return B;

  const prev = fs[(idxA - 1 + fs.length) % fs.length];
  const next = fs[(idxB + 1) % fs.length];
  const Ps = computeSpatialSurface(prev, nx, ny, solver);
  const Qs = computeSpatialSurface(next, nx, ny, solver);

  let hp = ta - prev.t;
  if (hp <= 0) hp += P;
  let hn = next.t - tb;
  if (hn <= 0) hn += P;

  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const out = new Float64Array(nx * ny);
  for (let i = 0; i < out.length; i++) {
    const m0 = ((B[i] - Ps[i]) / (hp + h)) * h;
    const m1 = ((Qs[i] - A[i]) / (h + hn)) * h;
    out[i] = h00 * A[i] + h10 * m0 + h01 * B[i] + h11 * m1;
  }
  return out;
}

/**
 * Evaluates a 4D hyper-surface across Section4D slices (W dimension) and timeline T.
 */
export function eval4DSurface(
  sections: Section4D[],
  activeSectionId: string,
  w: number,
  t: number,
  axis: AxisConfig,
  axis4D: Axis4DConfig,
  nx: number,
  ny: number,
  solver: SolverConfig
): Float64Array {
  if (sections.length === 0) return new Float64Array(nx * ny);

  if (!axis4D.interpolate4D || sections.length === 1) {
    const sec = sections.find((s) => s.id === activeSectionId) ?? sections[0];
    return evalTimelineSurface(sec.frames, t, axis, nx, ny, solver);
  }

  const ss = [...sections].sort((a, b) => a.w - b.w);
  const evalSec = (sec: Section4D) =>
    evalTimelineSurface(sec.frames, t, axis, nx, ny, solver);

  if (!axis4D.cyclic4D) {
    if (w <= ss[0].w + 1e-9) return evalSec(ss[0]);
    if (w >= ss[ss.length - 1].w - 1e-9) return evalSec(ss[ss.length - 1]);

    let idxA = 0;
    for (let i = 0; i < ss.length - 1; i++) {
      if (w >= ss[i].w && w <= ss[i + 1].w) {
        idxA = i;
        break;
      }
    }
    const idxB = idxA + 1;
    const h = Math.max(1e-9, ss[idxB].w - ss[idxA].w);
    const u = clamp((w - ss[idxA].w) / h, 0, 1);

    const A = evalSec(ss[idxA]);
    if (u < 1e-9) return A;
    const B = evalSec(ss[idxB]);
    if (u > 1 - 1e-9) return B;

    if (ss.length === 2) {
      const out = new Float64Array(A.length);
      for (let i = 0; i < out.length; i++) out[i] = A[i] * (1 - u) + B[i] * u;
      return out;
    }

    const hasPrev = idxA > 0;
    const hasNext = idxB < ss.length - 1;
    const P = hasPrev ? evalSec(ss[idxA - 1]) : A;
    const Q = hasNext ? evalSec(ss[idxB + 1]) : B;
    const hp = hasPrev ? Math.max(1e-9, ss[idxA].w - ss[idxA - 1].w) : h;
    const hn = hasNext ? Math.max(1e-9, ss[idxB + 1].w - ss[idxB].w) : h;

    const u2 = u * u;
    const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1;
    const h10 = u3 - 2 * u2 + u;
    const h01 = -2 * u3 + 3 * u2;
    const h11 = u3 - u2;

    const out = new Float64Array(A.length);
    for (let i = 0; i < out.length; i++) {
      const m0 = hasPrev ? ((B[i] - P[i]) / (hp + h)) * h : B[i] - A[i];
      const m1 = hasNext ? ((Q[i] - A[i]) / (h + hn)) * h : B[i] - A[i];
      out[i] = h00 * A[i] + h10 * m0 + h01 * B[i] + h11 * m1;
    }
    return out;
  }

  // Cyclic 4D W-interpolation
  const avgStep = (ss[ss.length - 1].w - ss[0].w) / Math.max(1, ss.length - 1);
  const periodW = Math.max(1e-6, ss[ss.length - 1].w - ss[0].w + avgStep);
  const wNorm = ss[0].w + ((((w - ss[0].w) % periodW) + periodW) % periodW);

  let idxA = ss.length - 1;
  let wa = ss[ss.length - 1].w;
  let wb = ss[0].w + periodW;
  for (let i = 0; i < ss.length - 1; i++) {
    if (wNorm >= ss[i].w && wNorm <= ss[i + 1].w) {
      idxA = i;
      wa = ss[i].w;
      wb = ss[i + 1].w;
      break;
    }
  }
  const idxB = (idxA + 1) % ss.length;
  const h = Math.max(1e-9, wb - wa);
  const u = clamp((wNorm - wa) / h, 0, 1);

  const A = evalSec(ss[idxA]);
  if (u < 1e-9) return A;
  const B = evalSec(ss[idxB]);
  if (u > 1 - 1e-9) return B;

  const prev = ss[(idxA - 1 + ss.length) % ss.length];
  const next = ss[(idxB + 1) % ss.length];
  const Ps = evalSec(prev);
  const Qs = evalSec(next);

  let hp = wa - prev.w;
  if (hp <= 0) hp += periodW;
  let hn = next.w - wb;
  if (hn <= 0) hn += periodW;

  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;

  const out = new Float64Array(A.length);
  for (let i = 0; i < out.length; i++) {
    const m0 = ((B[i] - Ps[i]) / (hp + h)) * h;
    const m1 = ((Qs[i] - A[i]) / (h + hn)) * h;
    out[i] = h00 * A[i] + h10 * m0 + h01 * B[i] + h11 * m1;
  }
  return out;
}

export function getSegmentSummary(
  frames: KeyframeState[],
  t: number,
  axis: AxisConfig
): string {
  if (frames.length <= 1) return 'un solo estado';
  const fs = [...frames].sort((a, b) => a.t - b.t);
  const fmt = (v: number) => `${Number(v.toFixed(2))}${axis.unit}`;

  if (!axis.cyclic) {
    if (t <= fs[0].t) return `≤ ${fmt(fs[0].t)} (extremo inicial)`;
    if (t >= fs[fs.length - 1].t)
      return `≥ ${fmt(fs[fs.length - 1].t)} (extremo final)`;
    for (let i = 0; i < fs.length - 1; i++) {
      if (t >= fs[i].t && t <= fs[i + 1].t) {
        return `${fmt(fs[i].t)} → ${fmt(fs[i + 1].t)} (abierto)`;
      }
    }
  }

  const P = getCyclicPeriod(axis, fs);
  const tNorm = fs[0].t + ((((t - fs[0].t) % P) + P) % P);
  for (let i = 0; i < fs.length - 1; i++) {
    if (tNorm >= fs[i].t && tNorm <= fs[i + 1].t) {
      return `${fmt(fs[i].t)} → ${fmt(fs[i + 1].t)} (cíclico)`;
    }
  }
  return `${fmt(fs[fs.length - 1].t)} → ${fmt(fs[0].t)} (cíclico)`;
}
