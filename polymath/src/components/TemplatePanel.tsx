import React, { useRef } from 'react';
import { TEMPLATE_CATALOG } from '../math/templates';
import { clamp } from '../math/surfaceSolver';
import type { TemplateId, TemplateParams } from '../types/polymath';
import { LiveRange } from './LiveRange';

interface TemplatePanelProps {
  params: TemplateParams;
  liveApply: boolean;
  onToggleLive: (live: boolean) => void;
  onChangeParams: (next: TemplateParams) => void;
  onApplyTemplate: (params: TemplateParams) => void;
}

const TEMPLATE_SVG_PATHS: Record<TemplateId, string> = {
  gaussian: 'M2 18 C7 18, 9 4, 14 4 C19 4, 21 18, 26 18',
  sigmoid_x: 'M2 18 C9 18, 11 4, 26 4',
  sigmoid_y: 'M3 4 C3 11, 25 11, 25 18',
  sigmoid_diag: 'M2 18 C8 16, 16 6, 26 4',
  double_sigmoid: 'M2 18 C6 18, 8 5, 11 5 L17 5 C20 5, 22 18, 26 18',
  paraboloid: 'M2 18 Q14 -2 26 18',
  saddle: 'M2 6 Q14 16 26 6 M6 19 Q14 8 22 19',
  sine_wave: 'M2 11 Q6 3 10 11 T18 11 T26 11',
  concentric: 'M14 11 m-9 0 a9 5 0 1 0 18 0 a9 5 0 1 0 -18 0 M14 11 m-4 0 a4 2 0 1 0 8 0 a4 2 0 1 0 -8 0',
  ramp: 'M2 18 L26 4',
  ridge: 'M2 15 L14 6 L26 15 M2 18 L14 9 L26 18',
  crater: 'M2 18 C6 18, 8 6, 11 6 Q14 13 17 6 C20 6, 22 18, 26 18',
  multipeak: 'M2 18 C5 18, 7 5, 9.5 5 C12 5, 13 13, 14 13 C15 13, 16 5, 18.5 5 C21 5, 23 18, 26 18',
  twist: 'M3 5 C11 17, 17 5, 25 17',
};

export const TemplatePanel: React.FC<TemplatePanelProps> = ({
  params,
  liveApply,
  onToggleLive,
  onChangeParams,
  onApplyTemplate,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const draggingPadRef = useRef(false);

  const meta =
    TEMPLATE_CATALOG.find((t) => t.id === params.id) ?? TEMPLATE_CATALOG[0];

  const update = (patch: Partial<TemplateParams>) => {
    onChangeParams({ ...params, ...patch });
  };

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = clamp((e.clientX - rect.left) / rect.width, 0.08, 0.92);
    const cy = clamp((e.clientY - rect.top) / rect.height, 0.08, 0.92);
    update({
      centerX: Math.round(cx * 50) / 50,
      centerY: Math.round(cy * 50) / 50,
    });
  };

  return (
    <div className="space-y-3">
      <div>
        <label
          htmlFor="template-select"
          className="block text-[11px] font-medium mb-1"
          style={{ color: 'var(--pm-muted)' }}
        >
          Plantilla (solo puntos clave)
        </label>
        <select
          id="template-select"
          value={params.id}
          onChange={(e) => update({ id: e.target.value as TemplateId })}
          className="w-full pm-input px-2.5 py-1.5 text-xs mb-2"
        >
          {TEMPLATE_CATALOG.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        {/* Visual Mini-Curve Picker Grid */}
        <div className="grid grid-cols-4 gap-1.5">
          {TEMPLATE_CATALOG.slice(0, 8).map((t) => {
            const active = params.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                title={t.name}
                onClick={() => update({ id: t.id })}
                className={`p-1.5 flex flex-col items-center gap-0.5 text-[10px] ${
                  active ? 'pm-btn-primary' : 'pm-btn pm-btn-ghost'
                }`}
              >
                <svg
                  viewBox="0 0 28 22"
                  className="w-7 h-5 stroke-current fill-none"
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d={TEMPLATE_SVG_PATHS[t.id]} />
                </svg>
                <span className="truncate w-full text-center">
                  {t.name.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>
        <p
          className="mt-1.5 text-[11px] leading-snug"
          style={{ color: 'var(--pm-muted)' }}
        >
          {meta.description}
        </p>
      </div>

      {/* Interactive XY Center Pad + Amplitude/Base */}
      <div className="flex gap-2.5 items-stretch">
        <div className="flex flex-col items-center">
          <span
            className="text-[10px] mb-1 font-mono"
            style={{ color: 'var(--pm-muted)' }}
          >
            Centro XY
          </span>
          <div
            ref={padRef}
            title="Arrastra para mover el centro de la plantilla"
            onPointerDown={(e) => {
              draggingPadRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              handlePadPointer(e);
            }}
            onPointerMove={(e) => {
              if (draggingPadRef.current) handlePadPointer(e);
            }}
            onPointerUp={() => {
              draggingPadRef.current = false;
            }}
            className="relative w-16 h-16 rounded-lg border cursor-crosshair touch-none shrink-0"
            style={{
              background: 'var(--pm-panel2)',
              borderColor: 'var(--pm-line)',
            }}
          >
            <div
              className="absolute inset-x-0 top-1/2 h-px"
              style={{ background: 'var(--pm-line)' }}
            />
            <div
              className="absolute inset-y-0 left-1/2 w-px"
              style={{ background: 'var(--pm-line)' }}
            />
            <div
              className="absolute w-3 h-3 rounded-full -translate-x-1/2 -translate-y-1/2 border-2 border-white shadow"
              style={{
                left: `${params.centerX * 100}%`,
                top: `${params.centerY * 100}%`,
                background: 'var(--pm-accent)',
              }}
            />
          </div>
        </div>

        <div className="flex-1 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label
                htmlFor="tpl-amp"
                className="block text-[11px] mb-0.5"
                style={{ color: 'var(--pm-muted)' }}
              >
                Amplitud
              </label>
              <input
                id="tpl-amp"
                type="number"
                step="any"
                value={params.amplitude}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ amplitude: v });
                }}
                className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
              />
            </div>
            <div>
              <label
                htmlFor="tpl-base"
                className="block text-[11px] mb-0.5"
                style={{ color: 'var(--pm-muted)' }}
              >
                Base
              </label>
              <input
                id="tpl-base"
                type="number"
                step="any"
                value={params.base}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  if (Number.isFinite(v)) update({ base: v });
                }}
                className="w-full pm-input px-2 py-1 text-xs font-mono tabular-nums"
              />
            </div>
          </div>

          <LiveRange
            label="Amplitud rápida"
            valueText={String(params.amplitude)}
            min={-100}
            max={200}
            step={1}
            value={Math.max(-100, Math.min(200, params.amplitude))}
            onChange={(v) => update({ amplitude: v })}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <LiveRange
          label="Ancho / Apertura"
          valueText={params.spread.toFixed(2)}
          min={0.2}
          max={1.4}
          step={0.05}
          value={params.spread}
          onChange={(v) => update({ spread: v })}
        />
        <LiveRange
          label="Ángulo"
          valueText={`${params.angleDeg}°`}
          min={0}
          max={360}
          step={5}
          value={params.angleDeg}
          onChange={(v) => update({ angleDeg: v })}
        />
      </div>

      <div>
        <label
          htmlFor="tpl-scope"
          className="block text-[11px] font-medium mb-1"
          style={{ color: 'var(--pm-muted)' }}
        >
          Modo de aplicación
        </label>
        <select
          id="tpl-scope"
          value={params.applyScope}
          onChange={(e) =>
            update({ applyScope: e.target.value as TemplateParams['applyScope'] })
          }
          className="w-full pm-input px-2 py-1 text-xs"
        >
          <option value="replace">Reemplazar puntos del estado actual</option>
          <option value="add">Sumar a los puntos existentes</option>
          <option value="all_frames">Aplicar en todos los estados de la sección</option>
        </select>
      </div>

      <label className="flex items-center gap-2 text-xs cursor-pointer pt-0.5">
        <input
          type="checkbox"
          checked={liveApply}
          onChange={(e) => onToggleLive(e.target.checked)}
          className="accent-cyan-500"
        />
        Modificar superficie en tiempo real al ajustar
      </label>

      <button
        type="button"
        onClick={() => onApplyTemplate(params)}
        className="w-full py-2 px-3 text-xs pm-btn-primary"
      >
        Aplicar plantilla como puntos clave
      </button>
    </div>
  );
};
