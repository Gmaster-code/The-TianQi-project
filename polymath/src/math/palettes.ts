export type RGB = [number, number, number];

export const PALETTES: Record<string, string[]> = {
  oceano: ['#0a2a5e', '#1768ac', '#2eb5d6', '#8ee3c8', '#f4f7b0'],
  viridis: ['#440154', '#3b528b', '#21908d', '#5dc863', '#fde725'],
  magma: ['#000004', '#3b0f70', '#8c2981', '#de4968', '#fe9f6d', '#fcfdbf'],
  turbo: [
    '#30123b',
    '#4662d7',
    '#36aaf9',
    '#1ae4b6',
    '#72fe5e',
    '#c7ef34',
    '#faba39',
    '#f66b19',
    '#ca2a04',
    '#7a0403',
  ],
  arcoiris: ['#5b3dd8', '#2a7de1', '#1fc8a3', '#7ddc3b', '#f7d02c', '#f58a1f', '#e8354a'],
  terreno: ['#2d6a4f', '#74a95a', '#c9d98a', '#e6d9a5', '#b08968', '#8d6e63', '#f5f5f5'],
  fuego: ['#12000f', '#5a0c2e', '#b81d3c', '#f26b21', '#ffc933', '#fffbe0'],
  hielo: ['#071a3a', '#124a8a', '#2f8fd0', '#8fd6f0', '#ffffff'],
  atardecer: ['#1b1464', '#5b2a86', '#b53471', '#ff6b6b', '#ffb347', '#ffe29a'],
  neon: ['#0d0221', '#541388', '#d90368', '#ff7b00', '#fff200'],
  pastel: ['#a8d8ff', '#c5b8ff', '#ffb8e1', '#ffd9a8', '#c9f5c0'],
  divergente: ['#2166ac', '#67a9cf', '#f7f7f7', '#ef8a62', '#b2182b'],
  gris: ['#101216', '#5a6270', '#c9ced6', '#ffffff'],
};

export const PALETTE_LABELS: Record<string, string> = {
  oceano: 'Océano',
  viridis: 'Viridis',
  magma: 'Magma',
  turbo: 'Turbo (espectro)',
  arcoiris: 'Arcoíris',
  terreno: 'Terreno (hipsométrico)',
  fuego: 'Fuego',
  hielo: 'Hielo',
  atardecer: 'Atardecer',
  neon: 'Neón',
  pastel: 'Pastel',
  divergente: 'Divergente (azul–blanco–rojo)',
  gris: 'Grises',
  custom: 'Personalizada (3 colores)',
};

export function hexToRgb(hex: string): RGB {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex;
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

export function rgbaFromHex(hex: string, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function getInkColors(bgHex: string) {
  return luminance(bgHex) < 0.5
    ? {
        text: '#e2edf7',
        sub: '#8aa0b5',
        grid: 'rgba(140,170,195,0.22)',
        edge: '#7890a4',
        floor: 'rgba(75,110,140,0.12)',
        contour: 'rgba(255,255,255,0.34)',
      }
    : {
        text: '#1e293b',
        sub: '#475569',
        grid: 'rgba(40,60,80,0.18)',
        edge: '#64748b',
        floor: 'rgba(60,90,120,0.10)',
        contour: 'rgba(15,23,42,0.34)',
      };
}

const lutCache = new Map<string, RGB[]>();

export function buildLUT(
  paletteName: string,
  invert: boolean,
  bands: number,
  customColors: [string, string, string]
): RGB[] {
  const rawStops =
    paletteName === 'custom'
      ? [...customColors]
      : [...(PALETTES[paletteName] || PALETTES.oceano)];
  if (invert) rawStops.reverse();
  const key = `${rawStops.join(',')}|${bands}`;
  const cached = lutCache.get(key);
  if (cached) return cached;

  const rg = rawStops.map(hexToRgb);
  const lut: RGB[] = [];
  for (let i = 0; i < 256; i++) {
    let t = i / 255;
    if (bands > 1) {
      t = Math.min(bands - 1, Math.floor(t * bands)) / (bands - 1);
    }
    const p = t * (rg.length - 1);
    const i0 = Math.min(rg.length - 2, Math.floor(p));
    const f = p - i0;
    const A = rg[i0];
    const B = rg[i0 + 1];
    lut.push([
      Math.round(A[0] + (B[0] - A[0]) * f),
      Math.round(A[1] + (B[1] - A[1]) * f),
      Math.round(A[2] + (B[2] - A[2]) * f),
    ]);
  }
  if (lutCache.size > 48) lutCache.clear();
  lutCache.set(key, lut);
  return lut;
}

export function buildGradientCss(lut: RGB[]): string {
  const stops: string[] = [];
  for (let i = 0; i <= 32; i++) {
    const c = lut[Math.round((i / 32) * 255)];
    stops.push(`rgb(${c[0]},${c[1]},${c[2]}) ${((i / 32) * 100).toFixed(1)}%`);
  }
  return `linear-gradient(90deg, ${stops.join(', ')})`;
}
