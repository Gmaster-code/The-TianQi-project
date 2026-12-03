import type { ControlPoint, TemplateId, TemplateParams } from '../types/polymath';
import { clamp } from './surfaceSolver';

export interface TemplateMeta {
  id: TemplateId;
  name: string;
  description: string;
}

export const TEMPLATE_CATALOG: TemplateMeta[] = [
  {
    id: 'gaussian',
    name: 'Gaussiana (Campana)',
    description: 'Pico central curvado con hombros de inflexión y base suave (9 pts)',
  },
  {
    id: 'sigmoid_x',
    name: 'Sigmoide en X',
    description: 'Transición logística suave de izquierda a derecha (7 pts)',
  },
  {
    id: 'sigmoid_y',
    name: 'Sigmoide en Y',
    description: 'Transición logística suave de arriba a abajo (7 pts)',
  },
  {
    id: 'sigmoid_diag',
    name: 'Sigmoide diagonal',
    description: 'Escalón suave orientado según el ángulo elegido (9 pts)',
  },
  {
    id: 'double_sigmoid',
    name: 'Doble sigmoide (Meseta)',
    description: 'Subida sigmoidal, meseta central y bajada suave (9 pts)',
  },
  {
    id: 'paraboloid',
    name: 'Paraboloide (Domo / Cuenco)',
    description: 'Curvatura cuadrática desde el vértice central (9 pts)',
  },
  {
    id: 'saddle',
    name: 'Silla de montar (Hiperbólico)',
    description: 'Sube en un eje y desciende en el eje ortogonal (9 pts)',
  },
  {
    id: 'sine_wave',
    name: 'Onda senoidal',
    description: 'Crestas y valles alternos con curvatura continua (9 pts)',
  },
  {
    id: 'concentric',
    name: 'Ondas concéntricas',
    description: 'Centro elevado rodeado de anillo de valle y cresta (13 pts)',
  },
  {
    id: 'ramp',
    name: 'Plano inclinado / Rampa',
    description: 'Pendiente lineal definida por esquinas clave (4 pts)',
  },
  {
    id: 'ridge',
    name: 'Cresta / Valle lineal',
    description: 'Lomo curvado a lo largo de una dirección ajustable (9 pts)',
  },
  {
    id: 'crater',
    name: 'Cráter / Volcán',
    description: 'Depresión central rodeada por anillo elevado suave (13 pts)',
  },
  {
    id: 'multipeak',
    name: 'Bimodal (Dos picos)',
    description: 'Dos máximos suaves separados por un cuello intermedio (10 pts)',
  },
  {
    id: 'twist',
    name: 'Torsión helicoidal',
    description: 'Esquinas alternadas y eje de torsión suave (7 pts)',
  },
];

function dedupeKeyPoints(
  raw: Array<{ u: number; v: number; z: number }>,
  nx: number,
  ny: number
): ControlPoint[] {
  const seen = new Map<number, ControlPoint>();
  for (const pt of raw) {
    const x = clamp(Math.round(clamp(pt.u, 0, 1) * (nx - 1)), 0, nx - 1);
    const y = clamp(Math.round(clamp(pt.v, 0, 1) * (ny - 1)), 0, ny - 1);
    const z = Math.round(pt.z * 100) / 100;
    seen.set(y * nx + x, { x, y, z });
  }
  return Array.from(seen.values());
}

function rotateNorm(
  du: number,
  dv: number,
  angleDeg: number
): [number, number] {
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [du * c - dv * s, du * s + dv * c];
}

/**
 * Generates sparse key control points for the requested mathematical template.
 * Never fills the entire grid — produces only 4 to 13 strategic points so the
 * user can inspect, drag, or fine-tune every single anchor directly.
 */
export function generateTemplateKeyPoints(
  params: TemplateParams,
  nx: number,
  ny: number
): ControlPoint[] {
  const { id, amplitude: A, base: B, centerX: cx, centerY: cy, spread, angleDeg } = params;
  const s = clamp(spread, 0.12, 1.5);
  const pts: Array<{ u: number; v: number; z: number }> = [];

  const addRotated = (du: number, dv: number, z: number) => {
    const [ru, rv] = rotateNorm(du, dv, angleDeg);
    pts.push({ u: cx + ru, v: cy + rv, z });
  };

  switch (id) {
    case 'gaussian': {
      // Apex + 4 inflection points at r = sigma (exp(-0.5) ~ 0.6065) + 4 base anchors at r = 2*sigma (exp(-2) ~ 0.135)
      const sig = 0.22 * s;
      pts.push({ u: cx, v: cy, z: B + A });
      const inf = sig;
      const baseR = sig * 1.9;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        addRotated(dx * inf, dy * inf, B + A * 0.6065);
      }
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const d = baseR * 0.7071;
        addRotated(dx * d, dy * d, B + A * 0.1353);
      }
      break;
    }

    case 'sigmoid_x':
    case 'sigmoid_y':
    case 'sigmoid_diag': {
      const ang = id === 'sigmoid_x' ? 0 : id === 'sigmoid_y' ? 90 : angleDeg;
      const w = 0.13 * s;
      const sig = (t: number) => 1 / (1 + Math.exp(-t));
      const rad = (ang * Math.PI) / 180;
      const dirX = Math.cos(rad);
      const dirY = Math.sin(rad);
      const perpX = -dirY * 0.34;
      const perpY = dirX * 0.34;

      // Sparse 9-11 key points: flat low plateau anchors, inflection at 50%, flat high plateau anchors
      const lowDist = Math.max(0.36, 2.8 * w);
      const midLowDist = 0.95 * w;
      const midHighDist = 0.95 * w;
      const highDist = Math.max(0.36, 2.8 * w);

      // Low plateau (3 pts across width)
      pts.push({ u: cx - dirX * lowDist, v: cy - dirY * lowDist, z: B });
      pts.push({ u: cx - dirX * lowDist + perpX, v: cy - dirY * lowDist + perpY, z: B });
      pts.push({ u: cx - dirX * lowDist - perpX, v: cy - dirY * lowDist - perpY, z: B });

      // Inflection zone (lower elbow, center 50%, upper elbow)
      pts.push({ u: cx - dirX * midLowDist, v: cy - dirY * midLowDist, z: B + A * sig(-1.6) });
      pts.push({ u: cx, v: cy, z: B + A * 0.5 });
      pts.push({ u: cx + dirX * midHighDist, v: cy + dirY * midHighDist, z: B + A * sig(1.6) });

      // High plateau (3 pts across width)
      pts.push({ u: cx + dirX * highDist, v: cy + dirY * highDist, z: B + A });
      pts.push({ u: cx + dirX * highDist + perpX, v: cy + dirY * highDist + perpY, z: B + A });
      pts.push({ u: cx + dirX * highDist - perpX, v: cy + dirY * highDist - perpY, z: B + A });
      break;
    }

    case 'double_sigmoid': {
      // Plateau centered at (cx, cy) with smooth sigmoidal rise & flat outer wings
      const halfW = 0.17 * s;
      const edge = 0.16 * s;
      const wing = Math.max(0.38, halfW + edge);
      addRotated(0, 0, B + A);
      addRotated(-halfW, 0, B + A * 0.55);
      addRotated(halfW, 0, B + A * 0.55);
      addRotated(-wing, 0, B);
      addRotated(wing, 0, B);
      addRotated(0, -0.28, B + A * 0.92);
      addRotated(0, 0.28, B + A * 0.92);
      addRotated(-wing, -0.28, B);
      addRotated(wing, -0.28, B);
      addRotated(-wing, 0.28, B);
      addRotated(wing, 0.28, B);
      break;
    }

    case 'paraboloid': {
      // Center vertex + 4 mid-ring points (75% drop) + 4 outer corner anchors (0%)
      const r1 = 0.22 * s;
      const r2 = 0.42 * s;
      pts.push({ u: cx, v: cy, z: B + A });
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        addRotated(dx * r1, dy * r1, B + A * (1 - (r1 / r2) ** 2));
      }
      for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const d = r2 * 0.7071;
        addRotated(dx * d, dy * d, B);
      }
      break;
    }

    case 'saddle': {
      // Hyperbolic paraboloid: z = B + A * (u^2 - v^2)
      const r = 0.36 * s;
      pts.push({ u: cx, v: cy, z: B });
      addRotated(r, 0, B + A);
      addRotated(-r, 0, B + A);
      addRotated(0, r, B - A);
      addRotated(0, -r, B - A);
      addRotated(r * 0.5, 0, B + A * 0.25);
      addRotated(-r * 0.5, 0, B + A * 0.25);
      addRotated(0, r * 0.5, B - A * 0.25);
      addRotated(0, -r * 0.5, B - A * 0.25);
      break;
    }

    case 'sine_wave': {
      // 3x3 key crests, zeros, and troughs across one period
      const span = 0.4 * s;
      for (const tu of [-1, 0, 1]) {
        const val = B + A * (tu === 0 ? 0 : tu > 0 ? 1 : -1) * 0.0 + A * Math.sin(tu * Math.PI * 0.5);
        addRotated(tu * span, -0.28, val);
        addRotated(tu * span, 0, val);
        addRotated(tu * span, 0.28, val);
      }
      break;
    }

    case 'concentric': {
      // Center peak + trough ring + outer crest ring
      const rTrough = 0.22 * s;
      const rOuter = 0.42 * s;
      pts.push({ u: cx, v: cy, z: B + A });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        addRotated(Math.cos(a) * rTrough, Math.sin(a) * rTrough, B - A * 0.35);
      }
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * Math.PI * 2;
        addRotated(Math.cos(a) * rOuter, Math.sin(a) * rOuter, B + A * 0.45);
      }
      break;
    }

    case 'ramp': {
      const r = 0.42;
      addRotated(-r, -r, B);
      addRotated(-r, r, B);
      addRotated(r, -r, B + A);
      addRotated(r, r, B + A);
      break;
    }

    case 'ridge': {
      // Smooth curved ridge along rotated Y axis
      const len = 0.34;
      const w = 0.22 * s;
      for (const dv of [-len, 0, len]) {
        addRotated(0, dv, B + A);
        addRotated(-w, dv, B + A * 0.32);
        addRotated(w, dv, B + A * 0.32);
      }
      break;
    }

    case 'crater': {
      // Depressed caldera center + high rim ring + low exterior anchors
      const rRim = 0.21 * s;
      const rOut = 0.43 * s;
      pts.push({ u: cx, v: cy, z: B - A * 0.25 });
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        addRotated(Math.cos(a) * rRim, Math.sin(a) * rRim, B + A);
      }
      for (let k = 0; k < 6; k++) {
        const a = ((k + 0.5) / 6) * Math.PI * 2;
        addRotated(Math.cos(a) * rOut, Math.sin(a) * rOut, B);
      }
      break;
    }

    case 'multipeak': {
      const sep = 0.25 * s;
      addRotated(-sep, 0, B + A);
      addRotated(sep, 0, B + A * 0.85);
      addRotated(0, 0, B + A * 0.25);
      // Shoulders around both peaks to preserve curved domes
      addRotated(-sep - 0.14 * s, 0, B + A * 0.35);
      addRotated(sep + 0.14 * s, 0, B + A * 0.3);
      addRotated(-sep, 0.2 * s, B + A * 0.35);
      addRotated(-sep, -0.2 * s, B + A * 0.35);
      addRotated(sep, 0.2 * s, B + A * 0.3);
      addRotated(sep, -0.2 * s, B + A * 0.3);
      addRotated(0, 0.38, B);
      break;
    }

    case 'twist': {
      const r = 0.4 * s;
      addRotated(0, 0, B + A * 0.5);
      addRotated(-r, -r, B);
      addRotated(r, -r, B + A);
      addRotated(r, r, B);
      addRotated(-r, r, B + A);
      addRotated(-r * 0.5, 0, B + A * 0.5);
      addRotated(r * 0.5, 0, B + A * 0.5);
      break;
    }
  }

  return dedupeKeyPoints(pts, nx, ny);
}
