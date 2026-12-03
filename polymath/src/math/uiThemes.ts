import { luminance, hexToRgb } from '../math/palettes';
import type { UiThemeConfig } from '../types/polymath';

export const UI_FONT_STACKS: Record<string, { label: string; stack: string }> = {
  jakarta: {
    label: 'Plus Jakarta Sans (Moderna)',
    stack: '"Plus Jakarta Sans", "Segoe UI", system-ui, sans-serif',
  },
  outfit: {
    label: 'Outfit (Geométrica limpia)',
    stack: '"Outfit", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  manrope: {
    label: 'Manrope (Editorial técnica)',
    stack: '"Manrope", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  dmsans: {
    label: 'DM Sans (Suave)',
    stack: '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
  },
  rounded: {
    label: 'Redondeada (Suave)',
    stack: 'ui-rounded, "SF Pro Rounded", "Outfit", "Trebuchet MS", sans-serif',
  },
  serif: {
    label: 'Serif (Académica)',
    stack: '"Iowan Old Style", "Palatino Linotype", Georgia, serif',
  },
  mono: {
    label: 'JetBrains Mono (Técnica)',
    stack: '"JetBrains Mono", ui-monospace, Consolas, monospace',
  },
  system: {
    label: 'Del sistema',
    stack: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  },
};

export interface ThemePresetMeta {
  id: string;
  label: string;
  isDark: boolean;
  values: Partial<UiThemeConfig>;
}

export const UI_THEME_PRESETS: ThemePresetMeta[] = [
  {
    id: 'medianoche',
    label: 'Medianoche',
    isDark: true,
    values: {
      bg1: '#070b14',
      bg2: '#0e1629',
      bg3: '#092234',
      panel: '#111a2e',
      panelAlpha: 0.72,
      text: '#eef4fc',
      muted: '#94a7c4',
      accent: '#38bdf8',
      accent2: '#2dd4bf',
      btn1: '#0ea5e9',
      btn2: '#2dd4bf',
      canvasBg: '#080d17',
      wireColor: '#bae6fd',
    },
  },
  {
    id: 'aurora',
    label: 'Aurora Boreal',
    isDark: true,
    values: {
      bg1: '#041418',
      bg2: '#09252e',
      bg3: '#19183a',
      panel: '#0c242c',
      panelAlpha: 0.7,
      text: '#e8fbf7',
      muted: '#8eb8b4',
      accent: '#2dd4bf',
      accent2: '#a78bfa',
      btn1: '#14b8a6',
      btn2: '#8b5cf6',
      canvasBg: '#06151a',
      wireColor: '#ccfbf1',
    },
  },
  {
    id: 'cobalto',
    label: 'Cobalto Studio',
    isDark: true,
    values: {
      bg1: '#090d1e',
      bg2: '#141936',
      bg3: '#1e1b4b',
      panel: '#171d3a',
      panelAlpha: 0.74,
      text: '#f1f5ff',
      muted: '#9ea9d1',
      accent: '#818cf8',
      accent2: '#38bdf8',
      btn1: '#6366f1',
      btn2: '#06b6d4',
      canvasBg: '#090c1a',
      wireColor: '#c7d2fe',
    },
  },
  {
    id: 'atardecer',
    label: 'Atardecer',
    isDark: true,
    values: {
      bg1: '#190c1e',
      bg2: '#2a1226',
      bg3: '#3c1a1e',
      panel: '#2f1529',
      panelAlpha: 0.72,
      text: '#fff2ec',
      muted: '#d1a8a0',
      accent: '#fb923c',
      accent2: '#f472b6',
      btn1: '#f43f5e',
      btn2: '#f59e0b',
      canvasBg: '#160b1b',
      wireColor: '#fed7aa',
    },
  },
  {
    id: 'bosque',
    label: 'Bosque Esmeralda',
    isDark: true,
    values: {
      bg1: '#07130d',
      bg2: '#0c2017',
      bg3: '#133121',
      panel: '#0f251b',
      panelAlpha: 0.72,
      text: '#eaf8ee',
      muted: '#96bfa4',
      accent: '#34d399',
      accent2: '#a3e635',
      btn1: '#10b981',
      btn2: '#84cc16',
      canvasBg: '#06110c',
      wireColor: '#bbf7d0',
    },
  },
  {
    id: 'neon',
    label: 'Neón Ciber',
    isDark: true,
    values: {
      bg1: '#090516',
      bg2: '#150a2c',
      bg3: '#210b3e',
      panel: '#180d33',
      panelAlpha: 0.7,
      text: '#f6efff',
      muted: '#baa6dc',
      accent: '#ec4899',
      accent2: '#22d3ee',
      btn1: '#ec4899',
      btn2: '#6366f1',
      canvasBg: '#070412',
      wireColor: '#f5d0fe',
    },
  },
  {
    id: 'grafito',
    label: 'Grafito Neutro',
    isDark: true,
    values: {
      bg1: '#0f1115',
      bg2: '#16181e',
      bg3: '#1e2129',
      panel: '#191c24',
      panelAlpha: 0.78,
      text: '#f1f3f7',
      muted: '#9da3b0',
      accent: '#60a5fa',
      accent2: '#cbd5e1',
      btn1: '#475569',
      btn2: '#3b82f6',
      canvasBg: '#0c0e12',
      wireColor: '#cbd5e1',
    },
  },
  {
    id: 'claro',
    label: 'Laboratorio Claro',
    isDark: false,
    values: {
      bg1: '#edf2ff',
      bg2: '#f8fafc',
      bg3: '#e6f7f4',
      panel: '#ffffff',
      panelAlpha: 0.84,
      text: '#0f172a',
      muted: '#52637a',
      accent: '#0284c7',
      accent2: '#0d9488',
      btn1: '#0284c7',
      btn2: '#14b8a6',
      canvasBg: '#f1f5f9',
      wireColor: '#334155',
    },
  },
];

export function defaultUiTheme(): UiThemeConfig {
  const base = UI_THEME_PRESETS[0].values;
  return {
    preset: 'medianoche',
    bgStyle: 'aurora',
    bgAnim: true,
    bg1: base.bg1!,
    bg2: base.bg2!,
    bg3: base.bg3!,
    panel: base.panel!,
    panelAlpha: base.panelAlpha!,
    text: base.text!,
    muted: base.muted!,
    accent: base.accent!,
    accent2: base.accent2!,
    btn1: base.btn1!,
    btn2: base.btn2!,
    btnAngle: 135,
    btnStyle: 'gradient',
    btnShape: 'round',
    blur: 18,
    radius: 14,
    density: 'normal',
    fontBody: 'jakarta',
    fontHead: 'outfit',
    fontCustom: '',
    fontSize: 14,
    canvasBg: base.canvasBg!,
    wireColor: base.wireColor!,
  };
}

export function applyUiThemeToDom(theme: UiThemeConfig): void {
  const root = document.documentElement;
  const s = root.style;
  const isLight = luminance(theme.panel) > 0.52;
  root.classList.toggle('dark', !isLight);

  const pr = hexToRgb(theme.panel);
  const ac1 = hexToRgb(theme.accent);
  const ac2 = hexToRgb(theme.accent2);

  s.setProperty('--pm-bg1', theme.bg1);
  s.setProperty('--pm-bg2', theme.bg2);
  s.setProperty('--pm-bg3', theme.bg3);
  s.setProperty('--pm-glow1', `rgba(${ac1[0]},${ac1[1]},${ac1[2]},0.22)`);
  s.setProperty('--pm-glow2', `rgba(${ac2[0]},${ac2[1]},${ac2[2]},0.16)`);
  s.setProperty(
    '--pm-panel',
    `rgba(${pr[0]},${pr[1]},${pr[2]},${theme.panelAlpha})`
  );
  s.setProperty('--pm-panel-solid', theme.panel);
  s.setProperty(
    '--pm-panel2',
    isLight ? 'rgba(15,23,42,0.05)' : 'rgba(255,255,255,0.06)'
  );
  s.setProperty(
    '--pm-line',
    isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.11)'
  );
  s.setProperty(
    '--pm-head',
    isLight ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.035)'
  );
  s.setProperty('--pm-text', theme.text);
  s.setProperty('--pm-muted', theme.muted);
  s.setProperty('--pm-accent', theme.accent);
  s.setProperty('--pm-accent2', theme.accent2);
  s.setProperty('--pm-btn1', theme.btn1);
  s.setProperty('--pm-btn2', theme.btn2);
  s.setProperty('--pm-btn-angle', `${theme.btnAngle}deg`);

  const avgBtnLum = (luminance(theme.btn1) + luminance(theme.btn2)) / 2;
  s.setProperty('--pm-btn-text', avgBtnLum > 0.56 ? '#0f172a' : '#ffffff');

  const btnRadiusMap: Record<UiThemeConfig['btnShape'], string> = {
    pill: '999px',
    round: `${Math.max(7, Math.round(theme.radius * 0.72))}px`,
    soft: `${Math.max(5, Math.round(theme.radius * 0.45))}px`,
    square: '4px',
  };
  s.setProperty('--pm-radius', `${theme.radius}px`);
  s.setProperty('--pm-btn-radius', btnRadiusMap[theme.btnShape] || '10px');
  s.setProperty('--pm-blur', `${theme.blur}px`);
  s.setProperty('--pm-fs', `${theme.fontSize}px`);
  s.setProperty(
    '--pm-sp',
    String({ compact: 0.8, normal: 1, roomy: 1.2 }[theme.density] ?? 1)
  );
  s.setProperty(
    '--pm-shadow',
    isLight
      ? '0 10px 32px rgba(15,23,42,0.09)'
      : '0 14px 40px rgba(0,0,0,0.34)'
  );

  const cleanCustom = theme.fontCustom.replace(/["\\;{}<>]/g, '').trim();
  const bodyStack =
    (cleanCustom ? `"${cleanCustom}", ` : '') +
    (UI_FONT_STACKS[theme.fontBody]?.stack || UI_FONT_STACKS.jakarta.stack);
  const headStack =
    theme.fontHead === 'igual'
      ? bodyStack
      : (cleanCustom ? `"${cleanCustom}", ` : '') +
        (UI_FONT_STACKS[theme.fontHead]?.stack || bodyStack);

  s.setProperty('--font-sans', bodyStack);
  s.setProperty('--font-head', headStack);
  s.colorScheme = isLight ? 'light' : 'dark';

  document.body.dataset.bg = theme.bgStyle;
  document.body.dataset.anim = theme.bgAnim ? 'on' : 'off';
  document.body.dataset.btn = theme.btnStyle;
}
