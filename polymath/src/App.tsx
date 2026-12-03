import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Download,
  Palette,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import { AppLogoModal, type BrandingConfig } from './components/AppLogoModal';
import { Canvas2D } from './components/Canvas2D';
import { Canvas3D } from './components/Canvas3D';
import { ExportModal } from './components/ExportModal';
import { Sidebar } from './components/Sidebar';
import { ThemeCustomizerModal } from './components/ThemeCustomizerModal';
import { Timeline4DBar } from './components/Timeline4DBar';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  clamp,
  clearSurfaceCache,
  eval4DSurface,
  getCyclicPeriod,
  getSegmentSummary,
} from './math/surfaceSolver';
import { generateTemplateKeyPoints } from './math/templates';
import { applyUiThemeToDom, defaultUiTheme } from './math/uiThemes';
import type {
  AxisConfig,
  CameraState,
  ControlPoint,
  DisplayConfig,
  KeyframeState,
  NudgeAxis,
  PolyMathProject,
  Section4D,
  SolverConfig,
  TemplateParams,
  UiThemeConfig,
} from './types/polymath';

const STORAGE_PROJECT_KEY = 'polymath_project_v7';
const STORAGE_DISPLAY_KEY = 'polymath_display_v7';
const STORAGE_UI_THEME_KEY = 'polymath_ui_theme_v7';
const STORAGE_BRANDING_KEY = 'polymath_branding_v7';

const DEFAULT_BRANDING: BrandingConfig = {
  appName: 'PolyMath',
  logoDataUrl: null,
  iconBg: '#090e17',
  iconRadius: 0.2,
};

function loadSavedBranding(): BrandingConfig {
  try {
    const raw = localStorage.getItem(STORAGE_BRANDING_KEY);
    if (raw) return { ...DEFAULT_BRANDING, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return DEFAULT_BRANDING;
}

const CAMERA_PRESETS: Record<'iso' | 'top' | 'front' | 'side', Partial<CameraState>> = {
  iso: { yaw: -2.22, pitch: 0.62, roll: 0 },
  top: { yaw: -Math.PI / 2, pitch: Math.PI / 2 - 0.002, roll: 0 },
  front: { yaw: -Math.PI / 2, pitch: 0.04, roll: 0 },
  side: { yaw: 0, pitch: 0.04, roll: 0 },
};

function uid(): string {
  return Math.random().toString(36).slice(2, 9);
}

function createInitialProject(): PolyMathProject {
  return {
    version: 7,
    nx: 64,
    ny: 48,
    solver: {
      method: 'rbf_multiquadric',
      smoothIterations: 1,
      peakCurvature: 3,
      idwPower: 2.5,
    },
    axis: {
      label: 'Hora',
      unit: ':00',
      min: 0,
      max: 23,
      step: 1,
      cyclic: true,
    },
    axis4D: {
      label: 'Sección 4D',
      unit: '',
      interpolate4D: false,
      cyclic4D: false,
    },
    sections: [
      {
        id: 'sec-0',
        w: 0,
        name: 'Base',
        frames: [
          {
            id: 'f-0',
            t: 0,
            border: null,
            points: [
              { x: 10, y: 10, z: 12 },
              { x: 48, y: 12, z: 32 },
              { x: 31, y: 24, z: 54 },
              { x: 24, y: 38, z: 8 },
            ],
          },
          {
            id: 'f-12',
            t: 12,
            border: null,
            points: [
              { x: 10, y: 10, z: 22 },
              { x: 48, y: 12, z: 68 },
              { x: 31, y: 24, z: 82 },
              { x: 46, y: 36, z: 18 },
            ],
          },
        ],
      },
    ],
    currentT: 6,
    currentW: 0,
    activeSectionId: 'sec-0',
  };
}

function createInitialDisplay(canvasBg: string, wireColor: string): DisplayConfig {
  return {
    displayMode: 'gradient',
    palette: 'oceano',
    palInvert: false,
    palBands: 0,
    customColors: ['#1d4ed8', '#fde047', '#dc2626'],
    heatmap: true,
    contours: true,
    legend: true,
    zScale: 1,
    surfaceColor: '#55a9d6',
    wireColor,
    pointColor: '#f59e0b',
    bgColor: canvasBg,
    opacity: 0.7,
    pointSize: 4,
    realAspect: true,
    perspective: true,
  };
}

function loadSavedProject(): PolyMathProject {
  try {
    const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PolyMathProject;
      if (parsed && Array.isArray(parsed.sections) && parsed.sections.length > 0) {
        return parsed;
      }
    }
  } catch {
    // ignore
  }
  return createInitialProject();
}

function loadSavedUiTheme(): UiThemeConfig {
  const base = defaultUiTheme();
  try {
    const raw = localStorage.getItem(STORAGE_UI_THEME_KEY);
    if (raw) return { ...base, ...JSON.parse(raw) };
  } catch {
    // ignore
  }
  return base;
}

function loadSavedDisplay(theme: UiThemeConfig): DisplayConfig {
  try {
    const raw = localStorage.getItem(STORAGE_DISPLAY_KEY);
    if (raw) {
      return {
        ...createInitialDisplay(theme.canvasBg, theme.wireColor),
        ...JSON.parse(raw),
      };
    }
  } catch {
    // ignore
  }
  return createInitialDisplay(theme.canvasBg, theme.wireColor);
}

export default function App() {
  const [uiTheme, setUiTheme] = useState<UiThemeConfig>(loadSavedUiTheme);
  const [project, setProject] = useState<PolyMathProject>(loadSavedProject);
  const [display, setDisplay] = useState<DisplayConfig>(() =>
    loadSavedDisplay(loadSavedUiTheme())
  );
  const [selectedIdx, setSelectedIdx] = useState<number>(-1);
  const [nudgeAxis, setNudgeAxis] = useState<NudgeAxis>('z');
  const [borderAll, setBorderAll] = useState<boolean>(true);
  const [playing, setPlaying] = useState<boolean>(false);
  const [playSpeed, setPlaySpeed] = useState<number>(1);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [themeOpen, setThemeOpen] = useState<boolean>(false);
  const [appModalOpen, setAppModalOpen] = useState<boolean>(false);
  const [branding, setBranding] = useState<BrandingConfig>(loadSavedBranding);
  const [liveTemplate, setLiveTemplate] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();
  const [templateParams, setTemplateParams] = useState<TemplateParams>({
    id: 'gaussian',
    amplitude: 70,
    base: 5,
    centerX: 0.5,
    centerY: 0.5,
    spread: 0.85,
    angleDeg: 0,
    applyScope: 'replace',
  });

  const [cam, setCam] = useState<CameraState>({
    yaw: -2.22,
    pitch: 0.62,
    roll: 0,
    d: 3.6,
    tx: 0,
    ty: 0,
    tz: 0.2,
  });

  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [redoStack, setRedoStack] = useState<string[]>([]);
  const pzInputRef = useRef<HTMLInputElement | null>(null);
  const animRef = useRef<number>(0);
  const toastTimerRef = useRef<number>(0);

  const notify = useCallback((msg: string) => {
    window.clearTimeout(toastTimerRef.current);
    setToastMsg(msg);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2200);
  }, []);

  // Apply UI Theme CSS variables & persist
  useEffect(() => {
    applyUiThemeToDom(uiTheme);
    try {
      localStorage.setItem(STORAGE_UI_THEME_KEY, JSON.stringify(uiTheme));
    } catch {
      // ignore
    }
  }, [uiTheme]);

  // Autosave project & display preferences
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
    } catch {
      // ignore
    }
  }, [project]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DISPLAY_KEY, JSON.stringify(display));
    } catch {
      // ignore
    }
  }, [display]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BRANDING_KEY, JSON.stringify(branding));
    } catch {
      // ignore
    }
    const name = branding.appName.trim() || 'PolyMath';
    document.title = `${name} — Editor de Superficies 4D`;
    const iconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (iconLink) {
      iconLink.href = branding.logoDataUrl || '/icon.svg';
    }
  }, [branding]);

  const handleThemeChange = useCallback(
    (next: UiThemeConfig) => {
      const canvasChanged =
        next.canvasBg !== uiTheme.canvasBg ||
        next.wireColor !== uiTheme.wireColor;
      setUiTheme(next);
      if (canvasChanged) {
        setDisplay((prev) => ({
          ...prev,
          bgColor: next.canvasBg,
          wireColor: next.wireColor,
        }));
      }
    },
    [uiTheme.canvasBg, uiTheme.wireColor]
  );

  const activeSection = useMemo<Section4D>(() => {
    return (
      project.sections.find((s) => s.id === project.activeSectionId) ??
      project.sections[0]
    );
  }, [project.sections, project.activeSectionId]);

  const activeFrame = useMemo<KeyframeState>(() => {
    const frames = activeSection.frames;
    if (frames.length === 0) {
      return { id: 'empty', t: project.axis.min, border: null, points: [] };
    }
    const period = project.axis.cyclic
      ? getCyclicPeriod(project.axis, [...frames].sort((a, b) => a.t - b.t))
      : Infinity;
    return frames.reduce((best, f) => {
      const dist = (a: number, b: number) => {
        const d = Math.abs(a - b);
        return Number.isFinite(period) ? Math.min(d, period - d) : d;
      };
      return dist(f.t, project.currentT) < dist(best.t, project.currentT)
        ? f
        : best;
    }, frames[0]);
  }, [activeSection.frames, project.currentT, project.axis]);

  const surface = useMemo(() => {
    return eval4DSurface(
      project.sections,
      project.activeSectionId,
      project.currentW,
      project.currentT,
      project.axis,
      project.axis4D,
      project.nx,
      project.ny,
      project.solver
    );
  }, [
    project.sections,
    project.activeSectionId,
    project.currentW,
    project.currentT,
    project.axis,
    project.axis4D,
    project.nx,
    project.ny,
    project.solver,
  ]);

  const stats = useMemo(() => {
    let mn = Infinity;
    let mx = -Infinity;
    let sum = 0;
    for (let i = 0; i < surface.length; i++) {
      const v = surface[i];
      if (v < mn) mn = v;
      if (v > mx) mx = v;
      sum += v;
    }
    return {
      min: Number.isFinite(mn) ? mn : 0,
      max: Number.isFinite(mx) ? mx : 0,
      mean: surface.length ? sum / surface.length : 0,
    };
  }, [surface]);

  const pushUndo = useCallback(
    (projSnapshot?: PolyMathProject) => {
      const snap = JSON.stringify(projSnapshot ?? project);
      setUndoStack((prev) => {
        if (prev.length > 0 && prev[prev.length - 1] === snap) return prev;
        const next = [...prev, snap];
        return next.length > 80 ? next.slice(next.length - 80) : next;
      });
      setRedoStack([]);
    },
    [project]
  );

  const undo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setRedoStack((r) => [...r, JSON.stringify(project)]);
      clearSurfaceCache();
      setProject(JSON.parse(target));
      setSelectedIdx(-1);
      return prev.slice(0, -1);
    });
  }, [project]);

  const redo = useCallback(() => {
    setRedoStack((prev) => {
      if (prev.length === 0) return prev;
      const target = prev[prev.length - 1];
      setUndoStack((u) => [...u, JSON.stringify(project)]);
      clearSurfaceCache();
      setProject(JSON.parse(target));
      setSelectedIdx(-1);
      return prev.slice(0, -1);
    });
  }, [project]);

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setProject((prev) => {
        const span = Math.max(1e-3, prev.axis.max - prev.axis.min);
        const speedPerSec = (span / 6) * playSpeed;
        let nextT = prev.currentT + dt * speedPerSec;
        if (nextT > prev.axis.max) {
          if (prev.axis.cyclic) {
            nextT = prev.axis.min + ((nextT - prev.axis.min) % span);
          } else {
            nextT = prev.axis.min;
          }
        }
        return { ...prev, currentT: nextT };
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playSpeed]);

  const mutateActiveFrame = useCallback(
    (updater: (frame: KeyframeState) => KeyframeState, jumpToFrame = true) => {
      setProject((prev) => {
        const sec =
          prev.sections.find((s) => s.id === prev.activeSectionId) ??
          prev.sections[0];
        const targetFrameId = activeFrame.id;
        const nextSections = prev.sections.map((s) => {
          if (s.id !== sec.id) return s;
          return {
            ...s,
            frames: s.frames.map((f) =>
              f.id === targetFrameId ? updater(f) : f
            ),
          };
        });
        return {
          ...prev,
          currentT: jumpToFrame ? activeFrame.t : prev.currentT,
          currentW: sec.w,
          sections: nextSections,
        };
      });
    },
    [activeFrame.id, activeFrame.t]
  );

  const selectedPoint: ControlPoint | null =
    selectedIdx >= 0 && selectedIdx < activeFrame.points.length
      ? activeFrame.points[selectedIdx]
      : null;

  const updateSelectedPoint = useCallback(
    (patch: Partial<ControlPoint>, recordUndo = false) => {
      if (selectedIdx < 0) return;
      if (recordUndo) pushUndo();
      mutateActiveFrame((f) => ({
        ...f,
        points: f.points.map((p, i) =>
          i === selectedIdx
            ? {
                x:
                  patch.x !== undefined
                    ? clamp(Math.round(patch.x), 0, project.nx - 1)
                    : p.x,
                y:
                  patch.y !== undefined
                    ? clamp(Math.round(patch.y), 0, project.ny - 1)
                    : p.y,
                z:
                  patch.z !== undefined && Number.isFinite(patch.z)
                    ? Math.round(patch.z * 100) / 100
                    : p.z,
              }
            : p
        ),
      }));
    },
    [selectedIdx, pushUndo, mutateActiveFrame, project.nx, project.ny]
  );

  const nudgeSelectedPoint = useCallback(
    (axisName: NudgeAxis, delta: number) => {
      if (selectedIdx < 0 || !selectedPoint) return;
      pushUndo();
      if (axisName === 'x') {
        updateSelectedPoint({ x: selectedPoint.x + delta });
      } else if (axisName === 'y') {
        updateSelectedPoint({ y: selectedPoint.y + delta });
      } else {
        updateSelectedPoint({ z: selectedPoint.z + delta });
      }
    },
    [selectedIdx, selectedPoint, pushUndo, updateSelectedPoint]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      const isTextLike =
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        (tag === 'INPUT' &&
          (target as HTMLInputElement).type !== 'range' &&
          (target as HTMLInputElement).type !== 'checkbox');

      const k = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y')) {
        if (isTextLike) return;
        e.preventDefault();
        if (k === 'y' || e.shiftKey) redo();
        else undo();
        return;
      }

      if (selectedIdx >= 0 && (k === 'x' || k === 'y' || k === 'z')) {
        if (
          !isTextLike ||
          ['input-px', 'input-py', 'input-pz'].includes(target?.id ?? '')
        ) {
          e.preventDefault();
          if (isTextLike && target) (target as HTMLElement).blur();
          setNudgeAxis(k as NudgeAxis);
          return;
        }
      }

      if (isTextLike) return;

      if (k === 'escape') {
        if (exportOpen) setExportOpen(false);
        else if (themeOpen) setThemeOpen(false);
        else if (appModalOpen) setAppModalOpen(false);
        else setSelectedIdx(-1);
        return;
      }

      if (k === ' ' && !exportOpen && !themeOpen && !appModalOpen) {
        e.preventDefault();
        setPlaying((p) => !p);
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIdx >= 0) {
        e.preventDefault();
        pushUndo();
        mutateActiveFrame((f) => ({
          ...f,
          points: f.points.filter((_, i) => i !== selectedIdx),
        }));
        setSelectedIdx(-1);
        return;
      }

      if (
        selectedIdx >= 0 &&
        ['arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(k)
      ) {
        e.preventDefault();
        const mult = e.shiftKey ? 5 : e.altKey && nudgeAxis === 'z' ? 0.25 : 1;
        let sign = 1;
        if (nudgeAxis === 'x') {
          sign = k === 'arrowright' || k === 'arrowup' ? 1 : -1;
        } else if (nudgeAxis === 'y') {
          sign = k === 'arrowdown' || k === 'arrowright' ? 1 : -1;
        } else {
          sign = k === 'arrowup' || k === 'arrowright' ? 1 : -1;
        }
        nudgeSelectedPoint(nudgeAxis, sign * mult);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedIdx,
    nudgeAxis,
    exportOpen,
    themeOpen,
    appModalOpen,
    undo,
    redo,
    pushUndo,
    mutateActiveFrame,
    nudgeSelectedPoint,
  ]);

  const getFitTarget = useCallback((): Partial<CameraState> => {
    const D = display.realAspect
      ? {
          W: (2 * (project.nx - 1)) / Math.max(project.nx - 1, project.ny - 1),
          H: (2 * (project.ny - 1)) / Math.max(project.nx - 1, project.ny - 1),
        }
      : { W: 2, H: 2 };
    const k = display.zScale / 100;
    const hz = Math.max(0.05, (stats.max - stats.min) * k);
    const R = Math.hypot(D.W / 2, D.H / 2, hz / 2);
    return { d: R * 2.35, tx: 0, ty: 0, tz: ((stats.max + stats.min) / 2) * k };
  }, [display.realAspect, display.zScale, project.nx, project.ny, stats.max, stats.min]);

  const animateCamera = useCallback(
    (target: Partial<CameraState>, ms = 300) => {
      cancelAnimationFrame(animRef.current);
      const start = { ...cam };
      const t0 = performance.now();
      const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
      const deltas: Partial<CameraState> = {};
      (Object.keys(target) as Array<keyof CameraState>).forEach((key) => {
        const val = target[key];
        if (val === undefined) return;
        deltas[key] =
          key === 'yaw' || key === 'roll'
            ? wrap(val - start[key])
            : val - start[key];
      });
      const step = (now: number) => {
        const u = Math.min(1, (now - t0) / ms);
        const ease = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) * (1 - u);
        setCam(() => {
          const next = { ...start };
          (Object.keys(deltas) as Array<keyof CameraState>).forEach((key) => {
            next[key] = start[key] + (deltas[key] ?? 0) * ease;
          });
          return next;
        });
        if (u < 1) animRef.current = requestAnimationFrame(step);
      };
      animRef.current = requestAnimationFrame(step);
    },
    [cam]
  );

  const handlePresetView = useCallback(
    (preset: 'iso' | 'top' | 'front' | 'side' | 'fit') => {
      const fit = getFitTarget();
      if (preset === 'fit') animateCamera(fit);
      else animateCamera({ ...fit, ...CAMERA_PRESETS[preset] });
    },
    [getFitTarget, animateCamera]
  );

  const applyTemplateToProject = useCallback(
    (params: TemplateParams, saveUndo = true) => {
      if (saveUndo) pushUndo();
      const keyPts = generateTemplateKeyPoints(params, project.nx, project.ny);
      setProject((prev) => {
        const sec =
          prev.sections.find((s) => s.id === prev.activeSectionId) ??
          prev.sections[0];
        const nextSections = prev.sections.map((s) => {
          if (s.id !== sec.id) return s;
          return {
            ...s,
            frames: s.frames.map((f) => {
              if (params.applyScope !== 'all_frames' && f.id !== activeFrame.id) {
                return f;
              }
              if (params.applyScope === 'add') {
                const map = new Map<number, ControlPoint>();
                f.points.forEach((p) => map.set(p.y * prev.nx + p.x, { ...p }));
                keyPts.forEach((kp) => {
                  const key = kp.y * prev.nx + kp.x;
                  const existing = map.get(key);
                  map.set(key, {
                    x: kp.x,
                    y: kp.y,
                    z: existing ? existing.z + kp.z : kp.z,
                  });
                });
                return { ...f, points: Array.from(map.values()) };
              }
              return { ...f, points: keyPts.map((p) => ({ ...p })) };
            }),
          };
        });
        return {
          ...prev,
          currentT:
            params.applyScope === 'all_frames' ? prev.currentT : activeFrame.t,
          sections: nextSections,
        };
      });
      setSelectedIdx(-1);
      if (saveUndo) notify(`Plantilla aplicada (${keyPts.length} puntos clave)`);
    },
    [pushUndo, project.nx, project.ny, activeFrame.id, activeFrame.t, notify]
  );

  const handleChangeTemplateParams = (next: TemplateParams) => {
    setTemplateParams(next);
    if (liveTemplate) {
      applyTemplateToProject(next, false);
    }
  };

  const handleNewPoint = () => {
    pushUndo();
    const cx = Math.round((project.nx - 1) / 2);
    const cy = Math.round((project.ny - 1) / 2);
    let pos: [number, number] | null = null;
    for (let r = 0; r <= Math.max(project.nx, project.ny) && !pos; r++) {
      for (let dy = -r; dy <= r && !pos; dy++) {
        for (let dx = -r; dx <= r && !pos; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          const x = cx + dx;
          const y = cy + dy;
          if (
            x >= 0 &&
            y >= 0 &&
            x < project.nx &&
            y < project.ny &&
            !activeFrame.points.some((p) => p.x === x && p.y === y)
          ) {
            pos = [x, y];
          }
        }
      }
    }
    if (!pos) return;
    const zVal = Math.round((surface[pos[1] * project.nx + pos[0]] ?? 0) * 100) / 100;
    const nextIdx = activeFrame.points.length;
    mutateActiveFrame((f) => ({
      ...f,
      points: [...f.points, { x: pos![0], y: pos![1], z: zVal }],
    }));
    setSelectedIdx(nextIdx);
  };

  const statusLabel = `${axisLabel(project.axis, project.currentT)} · ${project.nx} × ${project.ny} · W=${project.currentW.toFixed(1)} · Z ${Number(display.zScale.toPrecision(3))}×`;
  const isAtExactFrame = activeSection.frames.some(
    (f) => Math.abs(f.t - project.currentT) < 1e-4
  );
  const subStatusLabel = !isAtExactFrame
    ? `Interpolado (${getSegmentSummary(activeSection.frames, project.currentT, project.axis)}) · editar ajusta estado ${activeFrame.t}${project.axis.unit}`
    : undefined;

  return (
    <div
      className="min-h-screen flex flex-col"
      data-selected-point={selectedIdx}
      data-nudge-axis={nudgeAxis}
      data-sections-count={project.sections.length}
    >
      {/* Top Bar */}
      <header
        className="h-14 border-b px-5 flex items-center justify-between gap-6 pm-subhead backdrop-blur-md"
        style={{ borderColor: 'var(--pm-line)' }}
      >
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="text-base font-bold font-head tracking-tight whitespace-nowrap shrink-0 flex items-center gap-2.5"
        >
          {branding.logoDataUrl ? (
            <img
              src={branding.logoDataUrl}
              alt={branding.appName || 'Logo'}
              data-testid="custom-brand-logo"
              className="w-7 h-7 object-contain shadow"
              style={{
                backgroundColor:
                  branding.iconBg === 'transparent' ? 'transparent' : branding.iconBg,
                borderRadius: `${Math.round(branding.iconRadius * 28)}px`,
              }}
            />
          ) : (
            <span
              className="w-7 h-7 rounded-lg inline-grid place-items-center text-xs font-bold shadow"
              style={{
                background:
                  'linear-gradient(var(--pm-btn-angle), var(--pm-btn1), var(--pm-btn2))',
                color: 'var(--pm-btn-text)',
              }}
            >
              PM
            </span>
          )}
          {branding.appName.trim() || 'PolyMath'}
        </a>

        <nav
          aria-label="Resumen de espacio de trabajo"
          className="hidden md:flex items-center gap-5 text-xs font-medium"
          style={{ color: 'var(--pm-muted)' }}
        >
          <span className="whitespace-nowrap font-mono tabular-nums">
            Matriz {project.nx}×{project.ny}
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap font-mono tabular-nums">
            {project.sections.length}{' '}
            {project.sections.length === 1 ? 'sección 4D' : 'secciones 4D'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap">
            {project.axis.cyclic ? 'Eje cíclico' : 'Eje abierto'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="whitespace-nowrap font-mono tabular-nums">
            Mín {stats.min.toFixed(1)} / Máx {stats.max.toFixed(1)}
          </span>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          {isInstallable && !isInstalled && (
            <button
              type="button"
              onClick={install}
              data-testid="install-pwa-btn"
              className="pm-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <AppWindow className="w-3.5 h-3.5" />
              Instalar App
            </button>
          )}
          <button
            type="button"
            data-testid="open-app-logo-btn"
            onClick={() => setAppModalOpen(true)}
            className="pm-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
          >
            <AppWindow className="w-3.5 h-3.5" />
            Logo / .exe
          </button>
          <button
            type="button"
            data-testid="open-theme-btn"
            onClick={() => setThemeOpen((v) => !v)}
            className="pm-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs whitespace-nowrap shrink-0"
          >
            <Palette className="w-3.5 h-3.5" />
            Personalizar
          </button>
          <button
            type="button"
            onClick={() => setExportOpen(true)}
            data-testid="open-export-btn"
            className="pm-btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1680px] w-full mx-auto p-3 lg:p-4 flex flex-col lg:flex-row gap-4">
        <Sidebar
          nx={project.nx}
          ny={project.ny}
          solver={project.solver}
          axis={project.axis}
          display={display}
          borderVal={activeFrame.border}
          borderAll={borderAll}
          templateParams={templateParams}
          liveTemplate={liveTemplate}
          onApplyResolution={(nextNx, nextNy) => {
            const nx = clamp(Math.round(nextNx || 2), 2, 256);
            const ny = clamp(Math.round(nextNy || 2), 2, 256);
            pushUndo();
            clearSurfaceCache();
            setProject((prev) => ({
              ...prev,
              nx,
              ny,
              sections: prev.sections.map((s) => ({
                ...s,
                frames: s.frames.map((f) => ({
                  ...f,
                  points: f.points.map((p) => ({
                    x: Math.round((p.x / Math.max(1, prev.nx - 1)) * (nx - 1)),
                    y: Math.round((p.y / Math.max(1, prev.ny - 1)) * (ny - 1)),
                    z: p.z,
                  })),
                })),
              })),
            }));
            setSelectedIdx(-1);
            notify(`Resolución ${nx} × ${ny} aplicada`);
          }}
          onChangeSolver={(solver: SolverConfig) => {
            clearSurfaceCache();
            setProject((prev) => ({ ...prev, solver }));
          }}
          onSetBorder={(val, applyAll) => {
            pushUndo();
            setProject((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== activeSection.id) return s;
                return {
                  ...s,
                  frames: s.frames.map((f) =>
                    applyAll || f.id === activeFrame.id ? { ...f, border: val } : f
                  ),
                };
              }),
            }));
          }}
          onClearBorder={(applyAll) => {
            pushUndo();
            setProject((prev) => ({
              ...prev,
              sections: prev.sections.map((s) => {
                if (s.id !== activeSection.id) return s;
                return {
                  ...s,
                  frames: s.frames.map((f) =>
                    applyAll || f.id === activeFrame.id ? { ...f, border: null } : f
                  ),
                };
              }),
            }));
          }}
          onToggleBorderAll={setBorderAll}
          onChangeAxis={(nextAxis: AxisConfig) => {
            setProject((prev) => ({
              ...prev,
              axis: nextAxis,
              currentT: clamp(prev.currentT, nextAxis.min, nextAxis.max),
            }));
          }}
          onChangeDisplay={setDisplay}
          onAutoZScale={() => {
            let m = 0;
            for (let i = 0; i < surface.length; i++) {
              m = Math.max(m, Math.abs(surface[i]));
            }
            if (m < 1e-9) m = 100;
            const zScale = Number((70 / m).toPrecision(3));
            setDisplay((prev) => ({ ...prev, zScale }));
          }}
          onResetCamera={() => handlePresetView('iso')}
          onChangeTemplateParams={handleChangeTemplateParams}
          onToggleLiveTemplate={(live) => {
            if (live) pushUndo();
            setLiveTemplate(live);
            if (live) applyTemplateToProject(templateParams, false);
          }}
          onApplyTemplate={(params) => applyTemplateToProject(params, true)}
          onOpenExport={() => setExportOpen(true)}
          onOpenThemeCustomizer={() => setThemeOpen(true)}
        />

        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {/* Selection & X/Y/Z Arrow Nudge Bar */}
          <div className="pm-panel px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-[190px]">
              <div data-testid="selection-title" className="text-xs font-semibold">
                {selectedPoint
                  ? `Punto ${selectedIdx + 1} de ${activeFrame.points.length} · ${axisLabel(project.axis, activeFrame.t)}`
                  : 'Ningún punto seleccionado'}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                {selectedPoint
                  ? 'Pulsa X, Y o Z + flechas ←↑↓→ (Shift ×5) · Supr borra'
                  : 'Clic en el plano XY para crear o selecciona un punto'}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Segmented X / Y / Z + On-screen Nudge Arrows */}
              <div
                className="flex items-center gap-1 rounded-lg border p-0.5"
                style={{ background: 'var(--pm-panel2)', borderColor: 'var(--pm-line)' }}
                role="group"
                aria-label="Eje activo para mover con flechas"
              >
                <span className="px-1.5 text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                  Eje:
                </span>
                {(['x', 'y', 'z'] as const).map((ax) => (
                  <button
                    key={ax}
                    type="button"
                    data-testid={`nudge-axis-${ax}`}
                    disabled={!selectedPoint}
                    onClick={() => setNudgeAxis(ax)}
                    className={`px-2 py-0.5 text-xs font-mono font-semibold uppercase rounded transition-colors disabled:opacity-35 ${
                      nudgeAxis === ax && selectedPoint ? 'pm-btn-primary' : ''
                    }`}
                  >
                    {ax}
                  </button>
                ))}
                <div className="w-px h-4 mx-0.5" style={{ background: 'var(--pm-line)' }} />
                <button
                  type="button"
                  disabled={!selectedPoint}
                  aria-label="Disminuir en eje activo"
                  title="Mover negativo (-1)"
                  onClick={() => nudgeSelectedPoint(nudgeAxis, -1)}
                  className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!selectedPoint}
                  aria-label="Subir en eje activo"
                  title="Mover arriba"
                  onClick={() =>
                    nudgeSelectedPoint(nudgeAxis, nudgeAxis === 'y' ? -1 : 1)
                  }
                  className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!selectedPoint}
                  aria-label="Bajar en eje activo"
                  title="Mover abajo"
                  onClick={() =>
                    nudgeSelectedPoint(nudgeAxis, nudgeAxis === 'y' ? 1 : -1)
                  }
                  className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={!selectedPoint}
                  aria-label="Aumentar en eje activo"
                  title="Mover positivo (+1)"
                  onClick={() => nudgeSelectedPoint(nudgeAxis, 1)}
                  className="p-1 rounded hover:bg-white/10 disabled:opacity-30"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="input-px" className="text-xs font-mono" style={{ color: 'var(--pm-muted)' }}>
                  X
                </label>
                <input
                  id="input-px"
                  type="number"
                  step={1}
                  disabled={!selectedPoint}
                  value={selectedPoint ? selectedPoint.x : ''}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) updateSelectedPoint({ x: v }, true);
                  }}
                  className={`w-16 pm-input px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-40 ${
                    selectedPoint && nudgeAxis === 'x'
                      ? 'ring-1 ring-[var(--pm-accent)]'
                      : ''
                  }`}
                />

                <label htmlFor="input-py" className="text-xs font-mono" style={{ color: 'var(--pm-muted)' }}>
                  Y
                </label>
                <input
                  id="input-py"
                  type="number"
                  step={1}
                  disabled={!selectedPoint}
                  value={selectedPoint ? selectedPoint.y : ''}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) updateSelectedPoint({ y: v }, true);
                  }}
                  className={`w-16 pm-input px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-40 ${
                    selectedPoint && nudgeAxis === 'y'
                      ? 'ring-1 ring-[var(--pm-accent)]'
                      : ''
                  }`}
                />

                <label htmlFor="input-pz" className="text-xs font-mono" style={{ color: 'var(--pm-muted)' }}>
                  Z
                </label>
                <input
                  ref={pzInputRef}
                  id="input-pz"
                  type="number"
                  step="any"
                  disabled={!selectedPoint}
                  value={selectedPoint ? selectedPoint.z : ''}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    if (Number.isFinite(v)) updateSelectedPoint({ z: v }, true);
                  }}
                  className={`w-20 pm-input px-2 py-1 text-xs font-mono tabular-nums disabled:opacity-40 ${
                    selectedPoint && nudgeAxis === 'z'
                      ? 'ring-1 ring-[var(--pm-accent)]'
                      : ''
                  }`}
                />
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={undo}
                  title="Deshacer (Ctrl+Z)"
                  aria-label="Deshacer"
                  className="pm-btn pm-btn-ghost p-1.5 disabled:opacity-35"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={redoStack.length === 0}
                  onClick={redo}
                  title="Rehacer (Ctrl+Y)"
                  aria-label="Rehacer"
                  className="pm-btn pm-btn-ghost p-1.5 disabled:opacity-35"
                >
                  <Redo2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleNewPoint}
                  className="pm-btn-primary inline-flex items-center gap-1 px-2.5 py-1 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Nuevo
                </button>
                <button
                  type="button"
                  disabled={!selectedPoint}
                  onClick={() => {
                    if (selectedIdx < 0) return;
                    pushUndo();
                    mutateActiveFrame((f) => ({
                      ...f,
                      points: f.points.filter((_, i) => i !== selectedIdx),
                    }));
                    setSelectedIdx(-1);
                  }}
                  aria-label="Eliminar punto"
                  className="pm-btn-danger p-1.5 disabled:opacity-35"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={activeFrame.points.length === 0}
                  onClick={() => {
                    pushUndo();
                    mutateActiveFrame((f) => ({ ...f, points: [] }));
                    setSelectedIdx(-1);
                  }}
                  className="pm-btn pm-btn-ghost px-2 py-1 text-xs disabled:opacity-35"
                >
                  Vaciar
                </button>
              </div>
            </div>
          </div>

          {/* 2D + 3D Split Viewports */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-5">
              <Canvas2D
                nx={project.nx}
                ny={project.ny}
                surface={surface}
                points={activeFrame.points}
                border={activeFrame.border}
                selectedIdx={selectedIdx}
                nudgeAxis={nudgeAxis}
                display={display}
                onSelectPoint={(idx, focusZ) => {
                  setSelectedIdx(idx);
                  if (focusZ && pzInputRef.current) {
                    setNudgeAxis('z');
                  }
                }}
                onAddPoint={(pt) => {
                  pushUndo();
                  const nextIdx = activeFrame.points.length;
                  mutateActiveFrame((f) => ({
                    ...f,
                    points: [...f.points, pt],
                  }));
                  setSelectedIdx(nextIdx);
                  setNudgeAxis('z');
                }}
                onMovePointStart={() => pushUndo()}
                onMovePoint={(idx, x, y) => {
                  mutateActiveFrame((f) => ({
                    ...f,
                    points: f.points.map((p, i) =>
                      i === idx ? { ...p, x, y } : p
                    ),
                  }));
                }}
                onDeletePoint={(idx) => {
                  pushUndo();
                  mutateActiveFrame((f) => ({
                    ...f,
                    points: f.points.filter((_, i) => i !== idx),
                  }));
                  setSelectedIdx(-1);
                }}
              />
            </div>

            <div className="xl:col-span-7">
              <Canvas3D
                nx={project.nx}
                ny={project.ny}
                surface={surface}
                points={activeFrame.points}
                border={activeFrame.border}
                selectedIdx={selectedIdx}
                display={display}
                cam={cam}
                statusLabel={statusLabel}
                subStatusLabel={subStatusLabel}
                onCameraChange={setCam}
                onSelectPoint={(idx) => {
                  setSelectedIdx(idx);
                  setNudgeAxis('z');
                }}
                onStartZDrag={() => pushUndo()}
                onChangePointZ={(idx, z) => {
                  mutateActiveFrame((f) => ({
                    ...f,
                    points: f.points.map((p, i) =>
                      i === idx ? { ...p, z } : p
                    ),
                  }));
                }}
                onAnimateCamera={animateCamera}
                onPresetView={handlePresetView}
              />
            </div>
          </div>

          {/* 3D Time + 4D Sections Timeline Dock */}
          <Timeline4DBar
            axis={project.axis}
            axis4D={project.axis4D}
            sections={project.sections}
            activeSection={activeSection}
            activeFrame={activeFrame}
            currentT={project.currentT}
            currentW={project.currentW}
            playing={playing}
            playSpeed={playSpeed}
            onTogglePlay={() => setPlaying((p) => !p)}
            onChangePlaySpeed={setPlaySpeed}
            onChangeT={(t) => {
              setSelectedIdx(-1);
              setProject((prev) => ({ ...prev, currentT: t }));
            }}
            onChangeW={(w) => {
              setSelectedIdx(-1);
              setProject((prev) => ({ ...prev, currentW: w }));
            }}
            onSelectSection={(secId) => {
              const sec = project.sections.find((s) => s.id === secId);
              if (!sec) return;
              setSelectedIdx(-1);
              setProject((prev) => ({
                ...prev,
                activeSectionId: secId,
                currentW: sec.w,
              }));
            }}
            onAddSection4D={() => {
              pushUndo();
              const maxW = project.sections.reduce((m, s) => Math.max(m, s.w), -1);
              const nextW = maxW + 1;
              const newSec: Section4D = {
                id: `sec-${uid()}`,
                w: nextW,
                name: `Sección ${nextW + 1}`,
                frames: activeSection.frames.map((f) => ({
                  ...f,
                  id: `f-${uid()}`,
                  points: f.points.map((p) => ({ ...p })),
                })),
              };
              setProject((prev) => ({
                ...prev,
                sections: [...prev.sections, newSec],
                activeSectionId: newSec.id,
                currentW: newSec.w,
              }));
              setSelectedIdx(-1);
              notify(`Sección 4D «${newSec.name}» creada`);
            }}
            onDuplicateSection4D={(id) => {
              const src = project.sections.find((s) => s.id === id);
              if (!src) return;
              pushUndo();
              const maxW = project.sections.reduce((m, s) => Math.max(m, s.w), -1);
              const newSec: Section4D = {
                id: `sec-${uid()}`,
                w: maxW + 1,
                name: `${src.name} (copia)`,
                frames: src.frames.map((f) => ({
                  ...f,
                  id: `f-${uid()}`,
                  points: f.points.map((p) => ({ ...p })),
                })),
              };
              setProject((prev) => ({
                ...prev,
                sections: [...prev.sections, newSec],
                activeSectionId: newSec.id,
                currentW: newSec.w,
              }));
              setSelectedIdx(-1);
            }}
            onDeleteSection4D={(id) => {
              if (project.sections.length <= 1) return;
              pushUndo();
              setProject((prev) => {
                const remaining = prev.sections.filter((s) => s.id !== id);
                const nextActive = remaining[0];
                return {
                  ...prev,
                  sections: remaining,
                  activeSectionId: nextActive.id,
                  currentW: nextActive.w,
                };
              });
              setSelectedIdx(-1);
            }}
            onRenameSection4D={(id, name) => {
              pushUndo();
              setProject((prev) => ({
                ...prev,
                sections: prev.sections.map((s) =>
                  s.id === id ? { ...s, name } : s
                ),
              }));
            }}
            onToggleInterpolate4D={(v) =>
              setProject((prev) => ({
                ...prev,
                axis4D: { ...prev.axis4D, interpolate4D: v },
              }))
            }
            onToggleCyclic4D={(v) =>
              setProject((prev) => ({
                ...prev,
                axis4D: { ...prev.axis4D, cyclic4D: v },
              }))
            }
            onToggleCyclicT={(cyclic) =>
              setProject((prev) => ({
                ...prev,
                axis: { ...prev.axis, cyclic },
              }))
            }
            onSelectFrame={(t) => {
              setSelectedIdx(-1);
              setProject((prev) => ({ ...prev, currentT: t }));
            }}
            onAddFrame={(rawT) => {
              const t = clamp(rawT, project.axis.min, project.axis.max);
              if (activeSection.frames.some((f) => Math.abs(f.t - t) < 1e-4)) {
                return;
              }
              pushUndo();
              const newFrame: KeyframeState = {
                id: `f-${uid()}`,
                t,
                border: activeFrame.border,
                points: activeFrame.points.map((p) => ({ ...p })),
              };
              setProject((prev) => ({
                ...prev,
                currentT: t,
                sections: prev.sections.map((s) =>
                  s.id === activeSection.id
                    ? { ...s, frames: [...s.frames, newFrame] }
                    : s
                ),
              }));
              setSelectedIdx(-1);
            }}
            onDeleteFrame={() => {
              if (activeSection.frames.length <= 1) return;
              pushUndo();
              setProject((prev) => ({
                ...prev,
                sections: prev.sections.map((s) =>
                  s.id === activeSection.id
                    ? {
                        ...s,
                        frames: s.frames.filter((f) => f.id !== activeFrame.id),
                      }
                    : s
                ),
              }));
              setSelectedIdx(-1);
            }}
          />
        </div>
      </main>

      <ThemeCustomizerModal
        open={themeOpen}
        onClose={() => setThemeOpen(false)}
        theme={uiTheme}
        onChangeTheme={handleThemeChange}
        onNotify={notify}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        sections={project.sections}
        activeSectionId={project.activeSectionId}
        currentW={project.currentW}
        currentT={project.currentT}
        axis={project.axis}
        axis4D={project.axis4D}
        nx={project.nx}
        ny={project.ny}
        solver={project.solver}
        onImportProject={(imported) => {
          pushUndo();
          clearSurfaceCache();
          setProject(imported);
          setSelectedIdx(-1);
          notify('Proyecto cargado correctamente');
        }}
      />

      <AppLogoModal
        open={appModalOpen}
        onClose={() => setAppModalOpen(false)}
        branding={branding}
        onChangeBranding={setBranding}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstallPWA={install}
      />

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-4 left-4 z-50 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
        >
          Modo sin conexión — funcionando en caché local
        </div>
      )}

      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 pm-panel px-3.5 py-2 text-xs font-medium shadow-lg"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}

function axisLabel(axis: AxisConfig, t: number): string {
  const val = Number(t.toFixed(2));
  return `${axis.label} ${val}${axis.unit}`;
}
