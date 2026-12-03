import React, { useEffect, useRef } from 'react';
import { buildLUT, getInkColors, hexToRgb, rgbaFromHex } from '../math/palettes';
import { clamp } from '../math/surfaceSolver';
import type { CameraState, ControlPoint, DisplayConfig } from '../types/polymath';

interface Canvas3DProps {
  nx: number;
  ny: number;
  surface: Float64Array;
  points: ControlPoint[];
  border: number | null;
  selectedIdx: number;
  display: DisplayConfig;
  cam: CameraState;
  statusLabel: string;
  subStatusLabel?: string;
  onCameraChange: (next: CameraState) => void;
  onSelectPoint: (idx: number, focusZ?: boolean) => void;
  onStartZDrag: () => void;
  onChangePointZ: (idx: number, z: number) => void;
  onAnimateCamera: (target: Partial<CameraState>) => void;
  onPresetView: (preset: 'iso' | 'top' | 'front' | 'side' | 'fit') => void;
}

const PMAX = Math.PI / 2 - 0.002;
const LOGICAL_W = 800;
const LOGICAL_H = 580;

function niceStep(n: number): number {
  const raw = Math.max(n, 1) / 8;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return Math.max(
    1,
    Math.round((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p)
  );
}

export const Canvas3D: React.FC<Canvas3DProps> = ({
  nx,
  ny,
  surface,
  points,
  border,
  selectedIdx,
  display,
  cam,
  statusLabel,
  subStatusLabel,
  onCameraChange,
  onSelectPoint,
  onStartZDrag,
  onChangePointZ,
  onAnimateCamera,
  onPresetView,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controlScreenRef = useRef<Array<{ x: number; y: number; i: number }>>([]);
  const ptrsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dmodeRef = useRef<'orbit' | 'pan' | 'roll' | 'two' | 'z' | null>(null);
  const gestRef = useRef<{ cx: number; cy: number; dist: number; ang: number } | null>(null);
  const zdragRef = useRef<{
    i: number;
    startY: number;
    startZ: number;
    ppz: number;
    k: number;
    moved: boolean;
    undoSaved: boolean;
  } | null>(null);

  const dims = () => {
    if (!display.realAspect) return { W: 2, H: 2 };
    const m = Math.max(nx - 1, ny - 1);
    return { W: (2 * (nx - 1)) / m, H: (2 * (ny - 1)) / m };
  };

  const wpos = (x: number, y: number, z: number): [number, number, number] => {
    const D = dims();
    return [
      (x / Math.max(1, nx - 1) - 0.5) * D.W,
      (0.5 - y / Math.max(1, ny - 1)) * D.H,
      (z / 100) * display.zScale,
    ];
  };

  const camState = () => {
    const cp = Math.cos(cam.pitch);
    const sp = Math.sin(cam.pitch);
    const cy = Math.cos(cam.yaw);
    const sy = Math.sin(cam.yaw);
    const c: [number, number, number] = [cp * cy, cp * sy, sp];
    const f: [number, number, number] = [-c[0], -c[1], -c[2]];
    let r0: [number, number, number] = [f[1], -f[0], 0];
    const l = Math.hypot(r0[0], r0[1]) || 1;
    r0 = [r0[0] / l, r0[1] / l, 0];
    const u0: [number, number, number] = [
      r0[1] * f[2] - r0[2] * f[1],
      r0[2] * f[0] - r0[0] * f[2],
      r0[0] * f[1] - r0[1] * f[0],
    ];
    const cr = Math.cos(cam.roll);
    const sr = Math.sin(cam.roll);
    return {
      r: [
        r0[0] * cr + u0[0] * sr,
        r0[1] * cr + u0[1] * sr,
        r0[2] * cr + u0[2] * sr,
      ] as [number, number, number],
      u: [
        -r0[0] * sr + u0[0] * cr,
        -r0[1] * sr + u0[1] * cr,
        -r0[2] * sr + u0[2] * cr,
      ] as [number, number, number],
      f,
      pos: [
        cam.tx + c[0] * cam.d,
        cam.ty + c[1] * cam.d,
        cam.tz + c[2] * cam.d,
      ] as [number, number, number],
      focal: (LOGICAL_H * 0.5) / Math.tan(0.3927),
      ortho: !display.perspective,
      cx: LOGICAL_W / 2,
      cy: LOGICAL_H * 0.5,
    };
  };

  const proj = (
    C: ReturnType<typeof camState>,
    w: [number, number, number]
  ) => {
    const vx = w[0] - C.pos[0];
    const vy = w[1] - C.pos[1];
    const vz = w[2] - C.pos[2];
    const xc = vx * C.r[0] + vy * C.r[1] + vz * C.r[2];
    const yc = vx * C.u[0] + vy * C.u[1] + vz * C.u[2];
    const zc = vx * C.f[0] + vy * C.f[1] + vz * C.f[2];
    if (C.ortho) {
      const s = C.focal / cam.d;
      return { x: C.cx + xc * s, y: C.cy - yc * s, depth: zc, ok: true };
    }
    if (zc < 0.05) return { x: 0, y: 0, depth: zc, ok: false };
    const s = C.focal / zc;
    return { x: C.cx + xc * s, y: C.cy - yc * s, depth: zc, ok: true };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(LOGICAL_W * dpr);
    canvas.height = Math.round(LOGICAL_H * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    const I = getInkColors(display.bgColor);
    const C = camState();
    const P = (x: number, y: number, zz: number) => proj(C, wpos(x, y, zz));
    const fillRgb = hexToRgb(display.surfaceColor);

    ctx.fillStyle = display.bgColor;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    const seg = (a: ReturnType<typeof P>, b: ReturnType<typeof P>) => {
      if (!a.ok || !b.ok) return;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    // Floor plane & grid
    const corners = [
      [0, 0],
      [nx - 1, 0],
      [nx - 1, ny - 1],
      [0, ny - 1],
    ].map((p) => P(p[0], p[1], 0));
    const step = niceStep(Math.max(nx, ny) - 1);

    if (corners.every((c) => c.ok)) {
      ctx.beginPath();
      corners.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = I.floor;
      ctx.fill();
    }
    ctx.lineWidth = 1;
    ctx.strokeStyle = I.grid;
    for (let i = 0; i <= nx - 1; i += step) seg(P(i, 0, 0), P(i, ny - 1, 0));
    for (let j = 0; j <= ny - 1; j += step) seg(P(0, j, 0), P(nx - 1, j, 0));
    ctx.strokeStyle = I.edge;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) seg(corners[i], corners[(i + 1) % 4]);

    // Adaptive mesh including exact control point rows/columns
    const stride = Math.max(1, Math.ceil(Math.max(nx, ny) / 90));
    const xset = new Set<number>();
    const yset = new Set<number>();
    for (let x = 0; x < nx - 1; x += stride) xset.add(x);
    xset.add(nx - 1);
    for (let y = 0; y < ny - 1; y += stride) yset.add(y);
    yset.add(ny - 1);
    points.forEach((p) => {
      xset.add(clamp(Math.round(p.x), 0, nx - 1));
      yset.add(clamp(Math.round(p.y), 0, ny - 1));
    });

    const xs = [...xset].sort((a, b) => a - b);
    const ys = [...yset].sort((a, b) => a - b);
    const gw = xs.length;
    const gh = ys.length;
    const pr = new Array(gw * gh);
    const wp = new Array(gw * gh);
    const zv = new Float64Array(gw * gh);

    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const v = surface[ys[j] * nx + xs[i]] ?? 0;
        const w = wpos(xs[i], ys[j], v);
        const n = j * gw + i;
        zv[n] = v;
        wp[n] = w;
        pr[n] = proj(C, w);
      }
    }

    let zmn = Infinity;
    let zmx = -Infinity;
    for (let i = 0; i < zv.length; i++) {
      const v = zv[i];
      if (v < zmn) zmn = v;
      if (v > zmx) zmx = v;
    }
    const zr = zmx - zmn || 1;
    const lut = buildLUT(
      display.palette,
      display.palInvert,
      display.palBands,
      display.customColors
    );

    const tris: Array<{ t: [number, number, number]; depth: number }> = [];
    for (let j = 0; j < gh - 1; j++) {
      for (let i = 0; i < gw - 1; i++) {
        const a = j * gw + i;
        const b = a + 1;
        const c = a + gw + 1;
        const d = a + gw;
        const pair: Array<[number, number, number]> =
          (i + j) % 2 === 0
            ? [
                [a, b, c],
                [a, c, d],
              ]
            : [
                [a, b, d],
                [b, c, d],
              ];
        for (const t of pair) {
          const p0 = pr[t[0]];
          const p1 = pr[t[1]];
          const p2 = pr[t[2]];
          if (p0.ok && p1.ok && p2.ok) {
            tris.push({ t, depth: (p0.depth + p1.depth + p2.depth) / 3 });
          }
        }
      }
    }
    tris.sort((a, b) => b.depth - a.depth);

    const drawFaces = ['surface', 'gradient', 'triangles', 'overlay'].includes(
      display.displayMode
    );
    const drawEdges = ['wire', 'triangles', 'overlay'].includes(display.displayMode);

    const traceTri = (t: [number, number, number]) => {
      ctx.beginPath();
      ctx.moveTo(pr[t[0]].x, pr[t[0]].y);
      ctx.lineTo(pr[t[1]].x, pr[t[1]].y);
      ctx.lineTo(pr[t[2]].x, pr[t[2]].y);
      ctx.closePath();
    };

    if (drawFaces) {
      for (const T of tris) {
        const [a, b, c] = T.t;
        traceTri(T.t);
        let shade = 1;
        if (display.displayMode !== 'triangles') {
          const A = wp[a];
          const B = wp[b];
          const Q = wp[c];
          const ux = B[0] - A[0];
          const uy = B[1] - A[1];
          const uz = B[2] - A[2];
          const vx = Q[0] - A[0];
          const vy = Q[1] - A[1];
          const vz = Q[2] - A[2];
          const nrmX = uy * vz - uz * vy;
          const nrmY = uz * vx - ux * vz;
          const nrmZ = ux * vy - uy * vx;
          const nl = Math.hypot(nrmX, nrmY, nrmZ) || 1;
          shade =
            0.55 +
            0.45 *
              Math.abs((nrmX * C.f[0] + nrmY * C.f[1] + nrmZ * C.f[2]) / nl);
        }
        const base =
          display.displayMode === 'gradient'
            ? lut[Math.round(clamp(((zv[a] + zv[b] + zv[c]) / 3 - zmn) / zr, 0, 1) * 255)]
            : fillRgb;
        ctx.fillStyle = `rgba(${Math.round(base[0] * shade)},${Math.round(
          base[1] * shade
        )},${Math.round(base[2] * shade)},${display.opacity})`;
        ctx.fill();
      }
    }

    if (drawEdges) {
      ctx.strokeStyle = rgbaFromHex(
        display.wireColor,
        display.displayMode === 'wire' ? 0.88 : 0.65
      );
      ctx.lineWidth = display.displayMode === 'wire' ? 1.05 : 0.65;
      for (const T of tris) {
        traceTri(T.t);
        ctx.stroke();
      }
    }

    if (border !== null) {
      ctx.strokeStyle = display.pointColor;
      ctx.lineWidth = 2;
      const drawEdge = (ids: number[]) => {
        ctx.beginPath();
        let started = false;
        for (const n of ids) {
          const p = pr[n];
          if (!p.ok) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(p.x, p.y);
            started = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        }
        ctx.stroke();
      };
      const top: number[] = [];
      const bot: number[] = [];
      const left: number[] = [];
      const right: number[] = [];
      for (let i = 0; i < gw; i++) {
        top.push(i);
        bot.push((gh - 1) * gw + i);
      }
      for (let j = 0; j < gh; j++) {
        left.push(j * gw);
        right.push(j * gw + gw - 1);
      }
      [top, bot, left, right].forEach(drawEdge);
    }

    if (display.displayMode === 'points') {
      for (let n = 0; n < pr.length; n++) {
        const p = pr[n];
        if (!p.ok) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1.5, display.pointSize * 0.55), 0, Math.PI * 2);
        ctx.fillStyle = display.surfaceColor;
        ctx.fill();
      }
    }

    // Control point markers projected onto surface
    const screenPts: Array<{ x: number; y: number; i: number }> = [];
    points.forEach((p, i) => {
      const sxIdx = clamp(Math.round(p.x), 0, nx - 1);
      const syIdx = clamp(Math.round(p.y), 0, ny - 1);
      const sz = surface[syIdx * nx + sxIdx] ?? p.z;
      const q = P(p.x, p.y, sz);
      const q0 = P(p.x, p.y, 0);
      if (!q.ok) return;
      screenPts.push({ x: q.x, y: q.y, i });

      if (q0.ok) {
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(q0.x, q0.y);
        ctx.lineTo(q.x, q.y);
        ctx.stroke();
        ctx.restore();
        ctx.beginPath();
        ctx.arc(q0.x, q0.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.5)';
        ctx.fill();
      }

      const isSel = i === selectedIdx;
      ctx.beginPath();
      ctx.arc(
        q.x,
        q.y,
        isSel ? display.pointSize + 3 : display.pointSize + 1,
        0,
        Math.PI * 2
      );
      ctx.fillStyle = isSel ? '#fef08a' : display.pointColor;
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();

      if (isSel) {
        ctx.beginPath();
        ctx.arc(q.x, q.y, display.pointSize + 7, 0, Math.PI * 2);
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    });
    controlScreenRef.current = screenPts;

    // XYZ axis compass
    const gx = 46;
    const gy = LOGICAL_H - 44;
    const axes: Array<[number, number, number, string, string]> = [
      [1, 0, 0, 'X', '#f87171'],
      [0, 1, 0, 'Y', '#4ade80'],
      [0, 0, 1, 'Z', '#60a5fa'],
    ];
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.lineWidth = 2;
    for (const [ax, ay, az, label, color] of axes) {
      const ex = (ax * C.r[0] + ay * C.r[1] + az * C.r[2]) * 28;
      const ey = -(ax * C.u[0] + ay * C.u[1] + az * C.u[2]) * 28;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + ex, gy + ey);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillText(label, gx + ex * 1.25 - 3, gy + ey * 1.25 + 4);
    }

    // Color legend
    if (display.legend && display.displayMode === 'gradient') {
      const lx = LOGICAL_W - 42;
      const ly = 60;
      const lh = 180;
      const fmt = (v: number) =>
        String(Number(v.toFixed(Math.abs(v) < 10 ? 2 : Math.abs(v) < 1000 ? 1 : 0)));
      for (let i = 0; i < lh; i++) {
        const c = lut[Math.round((1 - i / (lh - 1)) * 255)];
        ctx.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`;
        ctx.fillRect(lx, ly + i, 13, 1.6);
      }
      ctx.strokeStyle = I.edge;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, 13, lh);
      ctx.fillStyle = I.text;
      ctx.font = '500 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(fmt(zmx), lx - 6, ly + 9);
      ctx.fillText(fmt((zmx + zmn) / 2), lx - 6, ly + lh / 2 + 4);
      ctx.fillText(fmt(zmn), lx - 6, ly + lh);
      ctx.textAlign = 'left';
    }

    // HUD Status Overlay
    ctx.fillStyle = I.text;
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(statusLabel, 14, 22);
    if (subStatusLabel) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '500 11px "JetBrains Mono", monospace';
      ctx.fillText(subStatusLabel, 14, 40);
    }

    ctx.restore();
  }, [nx, ny, surface, points, border, selectedIdx, display, cam, statusLabel, subStatusLabel]);

  const viewPos = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * LOGICAL_W,
      y: ((e.clientY - r.top) / r.height) * LOGICAL_H,
      k: LOGICAL_W / r.width,
    };
  };

  const hit3D = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const p = viewPos(e);
    let best = -1;
    let bd = 16 * p.k;
    for (const q of controlScreenRef.current) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < bd) {
        bd = d;
        best = q.i;
      }
    }
    return best;
  };

  const panCam = (base: CameraState, dx: number, dy: number): CameraState => {
    const C = camState();
    const k = base.d / C.focal;
    return {
      ...base,
      tx: base.tx - C.r[0] * dx * k + C.u[0] * dy * k,
      ty: base.ty - C.r[1] * dx * k + C.u[1] * dy * k,
      tz: base.tz - C.r[2] * dx * k + C.u[2] * dy * k,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.focus({ preventScroll: true });
    ptrsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture(e.pointerId);

    if (ptrsRef.current.size === 2) {
      const a = [...ptrsRef.current.values()];
      gestRef.current = {
        cx: (a[0].x + a[1].x) / 2,
        cy: (a[0].y + a[1].y) / 2,
        dist: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1,
        ang: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x),
      };
      dmodeRef.current = 'two';
      zdragRef.current = null;
      return;
    }

    if (ptrsRef.current.size > 2) return;
    const hit =
      e.button === 0 && !e.shiftKey && !e.altKey && !e.ctrlKey ? hit3D(e) : -1;

    if (hit >= 0) {
      onSelectPoint(hit, false);
      const pt = points[hit];
      if (!pt) return;
      const C = camState();
      const pp = proj(C, wpos(pt.x, pt.y, pt.z));
      const s = C.ortho ? C.focal / cam.d : C.focal / Math.max(pp.depth, 0.05);
      const uz = C.u[2] < 0 ? Math.min(C.u[2], -0.25) : Math.max(C.u[2], 0.25);
      zdragRef.current = {
        i: hit,
        startY: e.clientY,
        startZ: pt.z,
        ppz: (s * uz * display.zScale) / 100,
        k: viewPos(e).k,
        moved: false,
        undoSaved: false,
      };
      dmodeRef.current = 'z';
      return;
    }

    dmodeRef.current =
      e.button === 2 || e.button === 1 || e.shiftKey
        ? 'pan'
        : e.altKey || e.ctrlKey
        ? 'roll'
        : 'orbit';
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = ptrsRef.current.get(e.pointerId);
    if (!pt) return;
    const dx = e.clientX - pt.x;
    const dy = e.clientY - pt.y;
    pt.x = e.clientX;
    pt.y = e.clientY;
    const k = viewPos(e).k;

    if (dmodeRef.current === 'two' && ptrsRef.current.size === 2 && gestRef.current) {
      const a = [...ptrsRef.current.values()];
      const cx = (a[0].x + a[1].x) / 2;
      const cy = (a[0].y + a[1].y) / 2;
      const dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) || 1;
      const ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x);
      const g = gestRef.current;
      const panned = panCam(cam, (cx - g.cx) * k, (cy - g.cy) * k);
      onCameraChange({
        ...panned,
        d: clamp((cam.d * g.dist) / dist, 0.3, 40),
        roll:
          cam.roll + Math.atan2(Math.sin(ang - g.ang), Math.cos(ang - g.ang)),
      });
      gestRef.current = { cx, cy, dist, ang };
      return;
    }

    if (ptrsRef.current.size !== 1) return;

    if (dmodeRef.current === 'z' && zdragRef.current) {
      const zd = zdragRef.current;
      if (Math.abs(e.clientY - zd.startY) > 3) {
        if (!zd.undoSaved) {
          onStartZDrag();
          zd.undoSaved = true;
        }
        zd.moved = true;
      }
      if (zd.moved) {
        const nextZ = Math.round((zd.startZ - ((e.clientY - zd.startY) * zd.k) / zd.ppz) * 100) / 100;
        onChangePointZ(zd.i, nextZ);
      }
      return;
    }

    if (dmodeRef.current === 'orbit') {
      onCameraChange({
        ...cam,
        yaw: cam.yaw - dx * 0.008,
        pitch: clamp(cam.pitch + dy * 0.006, -PMAX, PMAX),
      });
    } else if (dmodeRef.current === 'pan') {
      onCameraChange(panCam(cam, dx * k, dy * k));
    } else if (dmodeRef.current === 'roll') {
      onCameraChange({ ...cam, roll: cam.roll + dx * 0.01 });
    }
  };

  const endPtr = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (
      dmodeRef.current === 'z' &&
      zdragRef.current &&
      !zdragRef.current.moved &&
      e.type === 'pointerup' &&
      e.pointerType !== 'touch'
    ) {
      onSelectPoint(zdragRef.current.i, true);
    }
    ptrsRef.current.delete(e.pointerId);
    if (ptrsRef.current.size === 0) {
      dmodeRef.current = null;
      zdragRef.current = null;
    } else if (ptrsRef.current.size === 1) {
      dmodeRef.current = 'orbit';
      zdragRef.current = null;
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    onCameraChange({
      ...cam,
      d: clamp(cam.d * (e.deltaY > 0 ? 1.1 : 0.909), 0.3, 40),
    });
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const h = hit3D(e);
    if (h >= 0 && points[h]) {
      const p = points[h];
      const w = wpos(p.x, p.y, p.z);
      onAnimateCamera({ tx: w[0], ty: w[1], tz: w[2] });
    } else {
      onPresetView('fit');
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const k = e.key.toLowerCase();
    // If a point is selected, arrow keys & X/Y/Z are handled globally for point nudging
    if (selectedIdx >= 0 && ['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'x', 'y', 'z'].includes(k)) {
      return;
    }
    if (k === 'arrowleft') onCameraChange({ ...cam, yaw: cam.yaw + 0.07 });
    else if (k === 'arrowright') onCameraChange({ ...cam, yaw: cam.yaw - 0.07 });
    else if (k === 'arrowup') onCameraChange({ ...cam, pitch: clamp(cam.pitch + 0.06, -PMAX, PMAX) });
    else if (k === 'arrowdown') onCameraChange({ ...cam, pitch: clamp(cam.pitch - 0.06, -PMAX, PMAX) });
    else if (k === 'a') onCameraChange(panCam(cam, 30, 0));
    else if (k === 'd') onCameraChange(panCam(cam, -30, 0));
    else if (k === 'w') onCameraChange(panCam(cam, 0, 30));
    else if (k === 's') onCameraChange(panCam(cam, 0, -30));
    else if (k === 'q') onCameraChange({ ...cam, roll: cam.roll - 0.06 });
    else if (k === 'e') onCameraChange({ ...cam, roll: cam.roll + 0.06 });
    else if (k === '+' || k === '=') onCameraChange({ ...cam, d: clamp(cam.d * 0.9, 0.3, 40) });
    else if (k === '-' || k === '_') onCameraChange({ ...cam, d: clamp(cam.d * 1.1, 0.3, 40) });
    else if (k === 'f') onPresetView('fit');
    else if (k === '1') onPresetView('iso');
    else if (k === '2') onPresetView('top');
    else if (k === '3') onPresetView('front');
    else if (k === '4') onPresetView('side');
    else return;
    e.preventDefault();
  };

  return (
    <div className="flex flex-col pm-panel overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b pm-subhead">
        <span className="text-xs font-semibold">
          Vista 3D
        </span>
        <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--pm-muted)' }}>
          Arrastrar control ajusta Z · Doble clic centra
        </span>
      </div>
      <div
        className="flex-1 flex items-center justify-center"
        style={{ background: display.bgColor }}
      >
        <canvas
          ref={canvasRef}
          data-testid="canvas-3d"
          tabIndex={0}
          className="w-full h-auto max-h-[540px] outline-none cursor-grab active:cursor-grabbing touch-none focus-visible:ring-2 focus-visible:ring-cyan-500"
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPtr}
          onPointerCancel={endPtr}
          onWheel={handleWheel}
          onDoubleClick={handleDoubleClick}
          onKeyDown={handleKeyDown}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-t pm-subhead">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['iso', 'Isométrica'],
              ['top', 'Planta'],
              ['front', 'Frontal'],
              ['side', 'Lateral'],
              ['fit', 'Ajustar'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => onPresetView(id)}
              className="px-2.5 py-1 text-xs pm-btn pm-btn-ghost whitespace-nowrap"
            >
              {label}
            </button>
          ))}
        </div>
        <span className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
          Órbita: izq. · Pan: der./Shift · Zoom: rueda · WASD cámara
        </span>
      </div>
    </div>
  );
};
