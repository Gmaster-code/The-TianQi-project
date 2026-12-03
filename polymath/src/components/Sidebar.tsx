import React, { useEffect, useState } from 'react';
import { ChevronDown, Palette } from 'lucide-react';
import { buildGradientCss, buildLUT, PALETTE_LABELS } from '../math/palettes';
import type {
  AxisConfig,
  DisplayConfig,
  DisplayMode,
  SolverConfig,
  SolverMethod,
  TemplateParams,
} from '../types/polymath';
import { LiveRange } from './LiveRange';
import { TemplatePanel } from './TemplatePanel';

interface SidebarProps {
  nx: number;
  ny: number;
  solver: SolverConfig;
  axis: AxisConfig;
  display: DisplayConfig;
  borderVal: number | null;
  borderAll: boolean;
  templateParams: TemplateParams;
  liveTemplate: boolean;
  onApplyResolution: (nx: number, ny: number) => void;
  onChangeSolver: (next: SolverConfig) => void;
  onSetBorder: (val: number, applyAll: boolean) => void;
  onClearBorder: (applyAll: boolean) => void;
  onToggleBorderAll: (all: boolean) => void;
  onChangeAxis: (next: AxisConfig) => void;
  onChangeDisplay: (next: DisplayConfig) => void;
  onAutoZScale: () => void;
  onResetCamera: () => void;
  onChangeTemplateParams: (next: TemplateParams) => void;
  onToggleLiveTemplate: (live: boolean) => void;
  onApplyTemplate: (params: TemplateParams) => void;
  onOpenExport: () => void;
  onOpenThemeCustomizer: () => void;
}

const Section: React.FC<{
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b last:border-b-0" style={{ borderColor: 'var(--pm-line)' }}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between py-2.5 px-1 text-left text-xs font-semibold transition-colors hover:opacity-90"
        style={{ color: 'var(--pm-text)' }}
      >
        <span>{title}</span>
        <ChevronDown
          className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`}
          style={{ color: 'var(--pm-muted)' }}
        />
      </button>
      {open && <div className="pb-3.5 px-1 space-y-2.5">{children}</div>}
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  nx,
  ny,
  solver,
  axis,
  display,
  borderVal,
  borderAll,
  templateParams,
  liveTemplate,
  onApplyResolution,
  onChangeSolver,
  onSetBorder,
  onClearBorder,
  onToggleBorderAll,
  onChangeAxis,
  onChangeDisplay,
  onAutoZScale,
  onResetCamera,
  onChangeTemplateParams,
  onToggleLiveTemplate,
  onApplyTemplate,
  onOpenExport,
  onOpenThemeCustomizer,
}) => {
  const [draftNx, setDraftNx] = useState(nx);
  const [draftNy, setDraftNy] = useState(ny);
  const [draftBorder, setDraftBorder] = useState<string>(
    borderVal !== null ? String(borderVal) : '0'
  );

  useEffect(() => {
    setDraftNx(nx);
    setDraftNy(ny);
  }, [nx, ny]);

  useEffect(() => {
    if (borderVal !== null) setDraftBorder(String(borderVal));
  }, [borderVal]);

  const lut = buildLUT(
    display.palette,
    display.palInvert,
    display.palBands,
    display.customColors
  );
  const palGradient = buildGradientCss(lut);
  const zRangeVal = Math.max(
    0,
    Math.min(100, Math.round(50 + 25 * Math.log10(Math.max(0.01, display.zScale))))
  );

  return (
    <aside className="w-full lg:w-[350px] shrink-0 pm-panel p-3.5 lg:max-h-[calc(100vh-84px)] lg:overflow-y-auto">
      <Section title="1. Matriz e Interpolación (Picos curvos)" defaultOpen>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label
              htmlFor="input-nx"
              className="block text-[11px] mb-1"
              style={{ color: 'var(--pm-muted)' }}
            >
              Resolución X
            </label>
            <input
              id="input-nx"
              type="number"
              min={2}
              max={256}
              value={draftNx}
              onChange={(e) => setDraftNx(Number(e.target.value))}
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label
              htmlFor="input-ny"
              className="block text-[11px] mb-1"
              style={{ color: 'var(--pm-muted)' }}
            >
              Resolución Y
            </label>
            <input
              id="input-ny"
              type="number"
              min={2}
              max={256}
              value={draftNy}
              onChange={(e) => setDraftNy(Number(e.target.value))}
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
        </div>
        <button
          type="button"
          onClick={() => onApplyResolution(draftNx, draftNy)}
          className="w-full py-1.5 text-xs pm-btn"
        >
          Aplicar resolución ({nx} × {ny})
        </button>

        <div>
          <label
            htmlFor="solver-method"
            className="block text-[11px] mb-1"
            style={{ color: 'var(--pm-muted)' }}
          >
            Motor de interpolación
          </label>
          <select
            id="solver-method"
            value={solver.method}
            onChange={(e) =>
              onChangeSolver({
                ...solver,
                method: e.target.value as SolverMethod,
              })
            }
            className="w-full pm-input px-2 py-1.5 text-xs"
          >
            <option value="rbf_multiquadric">
              RBF Multicuádrica (picos curvos suaves)
            </option>
            <option value="rbf_tps">
              Placa Delgada TPS (curvatura mínima)
            </option>
            <option value="idw_smooth">IDW Suavizado + Laplaciano</option>
          </select>
        </div>

        <LiveRange
          label="Curvatura de pico (radio)"
          ariaLabel="Curvatura de pico"
          valueText={solver.peakCurvature.toFixed(1)}
          min={0.5}
          max={10}
          step={0.5}
          value={solver.peakCurvature}
          onChange={(v) => onChangeSolver({ ...solver, peakCurvature: v })}
        />

        <LiveRange
          label="Suavizado espacial extra"
          ariaLabel="Suavizado espacial"
          valueText={String(solver.smoothIterations)}
          min={0}
          max={10}
          step={1}
          value={solver.smoothIterations}
          onChange={(v) => onChangeSolver({ ...solver, smoothIterations: v })}
        />

        {solver.method === 'idw_smooth' && (
          <LiveRange
            label="Exponente IDW (p)"
            ariaLabel="Exponente IDW"
            valueText={solver.idwPower.toFixed(1)}
            min={1.2}
            max={5}
            step={0.1}
            value={solver.idwPower}
            onChange={(v) => onChangeSolver({ ...solver, idwPower: v })}
          />
        )}
      </Section>

      <Section title="2. Plantillas Paramétricas (Puntos clave)" defaultOpen>
        <TemplatePanel
          params={templateParams}
          liveApply={liveTemplate}
          onToggleLive={onToggleLiveTemplate}
          onChangeParams={onChangeTemplateParams}
          onApplyTemplate={onApplyTemplate}
        />
      </Section>

      <Section title="3. Eje Temporal / 3.ª Dimensión">
        <div className="flex flex-wrap gap-1.5">
          {[
            { label: '24h (0–23)', min: 0, max: 23, step: 1, unit: ':00', name: 'Hora', cyclic: true },
            { label: '0–100%', min: 0, max: 100, step: 5, unit: '%', name: 'Ciclo', cyclic: false },
            { label: '0–360°', min: 0, max: 360, step: 15, unit: '°', name: 'Ángulo', cyclic: true },
            { label: '0–10 pasos', min: 0, max: 10, step: 1, unit: '', name: 'Paso', cyclic: false },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() =>
                onChangeAxis({
                  label: preset.name,
                  unit: preset.unit,
                  min: preset.min,
                  max: preset.max,
                  step: preset.step,
                  cyclic: preset.cyclic,
                })
              }
              className="px-2 py-1 text-[11px] pm-btn pm-btn-ghost"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Nombre del eje
            </label>
            <input
              type="text"
              value={axis.label}
              onChange={(e) => onChangeAxis({ ...axis, label: e.target.value })}
              className="w-full pm-input px-2 py-1 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Unidad
            </label>
            <input
              type="text"
              value={axis.unit}
              onChange={(e) => onChangeAxis({ ...axis, unit: e.target.value })}
              className="w-full pm-input px-2 py-1 text-xs font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Mín
            </label>
            <input
              type="number"
              step="any"
              value={axis.min}
              onChange={(e) =>
                onChangeAxis({ ...axis, min: Number(e.target.value) || 0 })
              }
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Máx
            </label>
            <input
              type="number"
              step="any"
              value={axis.max}
              onChange={(e) => {
                const v = Number(e.target.value);
                onChangeAxis({ ...axis, max: v > axis.min ? v : axis.min + 1 });
              }}
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Paso
            </label>
            <input
              type="number"
              step="any"
              min={0.01}
              value={axis.step}
              onChange={(e) =>
                onChangeAxis({
                  ...axis,
                  step: Math.max(0.01, Number(e.target.value) || 1),
                })
              }
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
        </div>
      </Section>

      <Section title="4. Bordes del Plano">
        <div className="flex gap-2 items-end">
          <div className="flex-1">
            <label
              htmlFor="border-val"
              className="block text-[11px] mb-1"
              style={{ color: 'var(--pm-muted)' }}
            >
              Valor de perímetro
            </label>
            <input
              id="border-val"
              type="number"
              step="any"
              value={draftBorder}
              onChange={(e) => {
                setDraftBorder(e.target.value);
                const v = parseFloat(e.target.value);
                if (borderVal !== null && Number.isFinite(v)) {
                  onSetBorder(v, borderAll);
                }
              }}
              className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const v = parseFloat(draftBorder);
              onSetBorder(Number.isFinite(v) ? v : 0, borderAll);
            }}
            className="px-3 py-1 text-xs pm-btn-primary"
          >
            Fijar
          </button>
          <button
            type="button"
            onClick={() => onClearBorder(borderAll)}
            className="px-2.5 py-1 text-xs pm-btn pm-btn-ghost"
          >
            Quitar
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={borderAll}
            onChange={(e) => onToggleBorderAll(e.target.checked)}
            className="accent-cyan-500"
          />
          Aplicar en todos los estados de la sección
        </label>
        <p className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
          {borderVal !== null
            ? `Borde fijo en ${borderVal}. Los puntos sobre el borde tienen prioridad.`
            : 'Sin borde fijo en el estado actual.'}
        </p>
      </Section>

      <Section title="5. Visualización 2D / 3D">
        <div>
          <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
            Modo de dibujo
          </label>
          <select
            value={display.displayMode}
            onChange={(e) =>
              onChangeDisplay({
                ...display,
                displayMode: e.target.value as DisplayMode,
              })
            }
            className="w-full pm-input px-2 py-1.5 text-xs"
          >
            <option value="gradient">Superficie con gradiente</option>
            <option value="surface">Superficie sólida</option>
            <option value="overlay">Superficie + triángulos + controles</option>
            <option value="triangles">Triángulos rellenos</option>
            <option value="wire">Solo aristas</option>
            <option value="points">Todos los vértices</option>
            <option value="controls">Solo puntos de control</option>
          </select>
        </div>

        <div>
          <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
            Paleta de superficie
          </label>
          <select
            value={display.palette}
            onChange={(e) =>
              onChangeDisplay({ ...display, palette: e.target.value })
            }
            className="w-full pm-input px-2 py-1.5 text-xs"
          >
            {Object.entries(PALETTE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
          <div
            className="h-3 rounded-full mt-1.5 border"
            style={{ background: palGradient, borderColor: 'var(--pm-line)' }}
          />
        </div>

        {display.palette === 'custom' && (
          <div className="grid grid-cols-3 gap-2">
            {([0, 1, 2] as const).map((idx) => (
              <input
                key={idx}
                type="color"
                value={display.customColors[idx]}
                onChange={(e) => {
                  const next = [...display.customColors] as [
                    string,
                    string,
                    string
                  ];
                  next[idx] = e.target.value;
                  onChangeDisplay({ ...display, customColors: next });
                }}
                className="w-full h-7 rounded cursor-pointer pm-input p-0.5"
              />
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 items-center">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.palInvert}
              onChange={(e) =>
                onChangeDisplay({ ...display, palInvert: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Invertir paleta
          </label>
          <LiveRange
            label="Bandas"
            valueText={display.palBands > 1 ? String(display.palBands) : 'continuo'}
            min={0}
            max={16}
            step={1}
            value={display.palBands}
            onChange={(v) => onChangeDisplay({ ...display, palBands: v })}
          />
        </div>

        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.heatmap}
              onChange={(e) =>
                onChangeDisplay({ ...display, heatmap: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Mapa de calor en plano XY
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.contours}
              onChange={(e) =>
                onChangeDisplay({ ...display, contours: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Curvas de nivel (isolíneas 2D)
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.legend}
              onChange={(e) =>
                onChangeDisplay({ ...display, legend: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Leyenda de escala en 3D
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.realAspect}
              onChange={(e) =>
                onChangeDisplay({ ...display, realAspect: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Proporción real de matriz
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={display.perspective}
              onChange={(e) =>
                onChangeDisplay({ ...display, perspective: e.target.checked })
              }
              className="accent-cyan-500"
            />
            Proyección en perspectiva
          </label>
        </div>

        <div>
          <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
            Exageración vertical (Z×)
          </label>
          <div className="flex gap-2 mb-1.5">
            <input
              type="number"
              step="any"
              min={0.001}
              max={10000}
              value={display.zScale}
              onChange={(e) => {
                const v = parseFloat(e.target.value);
                if (v > 0) onChangeDisplay({ ...display, zScale: Math.min(10000, v) });
              }}
              className="flex-1 pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={onAutoZScale}
              className="px-2.5 py-1 text-xs pm-btn pm-btn-ghost"
            >
              Auto
            </button>
          </div>
          <LiveRange
            ariaLabel="Exageración vertical"
            min={0}
            max={100}
            step={1}
            value={zRangeVal}
            onChange={(v) =>
              onChangeDisplay({
                ...display,
                zScale: Number(Math.pow(10, (v - 50) / 25).toPrecision(3)),
              })
            }
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <LiveRange
            label="Opacidad"
            valueText={`${Math.round(display.opacity * 100)}%`}
            min={5}
            max={100}
            step={1}
            value={Math.round(display.opacity * 100)}
            onChange={(v) => onChangeDisplay({ ...display, opacity: v / 100 })}
          />
          <LiveRange
            label="Puntos"
            valueText={String(display.pointSize)}
            min={2}
            max={10}
            step={1}
            value={display.pointSize}
            onChange={(v) => onChangeDisplay({ ...display, pointSize: v })}
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Color superficie
            </label>
            <input
              type="color"
              value={display.surfaceColor}
              onChange={(e) =>
                onChangeDisplay({ ...display, surfaceColor: e.target.value })
              }
              className="w-full h-7 rounded cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Color triángulos
            </label>
            <input
              type="color"
              value={display.wireColor}
              onChange={(e) =>
                onChangeDisplay({ ...display, wireColor: e.target.value })
              }
              className="w-full h-7 rounded cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Color puntos
            </label>
            <input
              type="color"
              value={display.pointColor}
              onChange={(e) =>
                onChangeDisplay({ ...display, pointColor: e.target.value })
              }
              className="w-full h-7 rounded cursor-pointer"
            />
          </div>
          <div>
            <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
              Fondo 2D/3D
            </label>
            <input
              type="color"
              value={display.bgColor}
              onChange={(e) =>
                onChangeDisplay({ ...display, bgColor: e.target.value })
              }
              className="w-full h-7 rounded cursor-pointer"
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onResetCamera}
          className="w-full py-1.5 text-xs pm-btn pm-btn-ghost"
        >
          Restablecer cámara 3D
        </button>
      </Section>

      <div className="pt-2.5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onOpenThemeCustomizer}
          className="py-2 px-2.5 text-xs pm-btn inline-flex items-center justify-center gap-1.5"
        >
          <Palette className="w-3.5 h-3.5" />
          Personalizar UI
        </button>
        <button
          type="button"
          onClick={onOpenExport}
          className="py-2 px-2.5 text-xs pm-btn-primary"
        >
          Exportar datos
        </button>
      </div>
    </aside>
  );
};
