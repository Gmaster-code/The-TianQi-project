import React, { useState } from 'react';
import { Copy, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { getSegmentSummary } from '../math/surfaceSolver';
import type {
  Axis4DConfig,
  AxisConfig,
  KeyframeState,
  Section4D,
} from '../types/polymath';
import { LiveRange } from './LiveRange';

interface Timeline4DBarProps {
  axis: AxisConfig;
  axis4D: Axis4DConfig;
  sections: Section4D[];
  activeSection: Section4D;
  activeFrame: KeyframeState;
  currentT: number;
  currentW: number;
  playing: boolean;
  playSpeed: number;
  onTogglePlay: () => void;
  onChangePlaySpeed: (speed: number) => void;
  onChangeT: (t: number) => void;
  onChangeW: (w: number) => void;
  onSelectSection: (sectionId: string) => void;
  onAddSection4D: () => void;
  onDuplicateSection4D: (id: string) => void;
  onDeleteSection4D: (id: string) => void;
  onRenameSection4D: (id: string, name: string) => void;
  onToggleInterpolate4D: (v: boolean) => void;
  onToggleCyclic4D: (v: boolean) => void;
  onToggleCyclicT: (v: boolean) => void;
  onSelectFrame: (t: number) => void;
  onAddFrame: (t: number) => void;
  onDeleteFrame: () => void;
}

export const Timeline4DBar: React.FC<Timeline4DBarProps> = ({
  axis,
  axis4D,
  sections,
  activeSection,
  activeFrame,
  currentT,
  currentW,
  playing,
  playSpeed,
  onTogglePlay,
  onChangePlaySpeed,
  onChangeT,
  onChangeW,
  onSelectSection,
  onAddSection4D,
  onDuplicateSection4D,
  onDeleteSection4D,
  onRenameSection4D,
  onToggleInterpolate4D,
  onToggleCyclic4D,
  onToggleCyclicT,
  onSelectFrame,
  onAddFrame,
  onDeleteFrame,
}) => {
  const [newFrameT, setNewFrameT] = useState<string>(
    String(Math.round(((axis.min + axis.max) / 2) * 10) / 10)
  );
  const [editingNameId, setEditingNameId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const sortedFrames = [...activeSection.frames].sort((a, b) => a.t - b.t);
  const sortedSections = [...sections].sort((a, b) => a.w - b.w);
  const wMin = sortedSections[0]?.w ?? 0;
  const wMax = sortedSections[sortedSections.length - 1]?.w ?? 0;

  const formatT = (v: number) => `${Number(v.toFixed(2))}${axis.unit}`;
  const segLabel = getSegmentSummary(sortedFrames, currentT, axis);

  return (
    <div className="pm-panel p-3.5 space-y-3">
      {/* Row 1: 3rd Dimension (Timeline / Axis T) */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={playing ? 'Pausar animación' : 'Reproducir animación'}
              className="pm-btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              {playing ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  Pausa
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Reproducir
                </>
              )}
            </button>

            <select
              aria-label="Velocidad de reproducción"
              value={playSpeed}
              onChange={(e) => onChangePlaySpeed(Number(e.target.value))}
              className="pm-input px-2 py-1 text-xs font-mono tabular-nums"
            >
              <option value={0.5}>0.5×</option>
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
            </select>

            <div className="text-xs font-mono tabular-nums">
              {axis.label}: <strong>{formatT(currentT)}</strong>
            </div>
            <span
              className="text-[11px] hidden sm:inline"
              style={{ color: 'var(--pm-muted)' }}
            >
              · {segLabel}
            </span>
          </div>

          <div
            className="flex items-center rounded-lg border p-0.5"
            style={{ background: 'var(--pm-panel2)', borderColor: 'var(--pm-line)' }}
          >
            <button
              type="button"
              onClick={() => onToggleCyclicT(true)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                axis.cyclic ? 'pm-btn-primary' : ''
              }`}
              style={axis.cyclic ? undefined : { color: 'var(--pm-muted)' }}
            >
              Cíclico
            </button>
            <button
              type="button"
              onClick={() => onToggleCyclicT(false)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                !axis.cyclic ? 'pm-btn-primary' : ''
              }`}
              style={!axis.cyclic ? undefined : { color: 'var(--pm-muted)' }}
            >
              No cíclico
            </button>
          </div>
        </div>

        <LiveRange
          ariaLabel={`Deslizador de ${axis.label}`}
          testId="timeline-slider"
          min={axis.min}
          max={axis.max}
          step={Math.max(0.05, axis.step / 4)}
          value={Math.max(axis.min, Math.min(axis.max, currentT))}
          onChange={onChangeT}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] mr-1" style={{ color: 'var(--pm-muted)' }}>
              Estados clave:
            </span>
            {sortedFrames.map((f) => {
              const isActive = f.id === activeFrame.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onSelectFrame(f.t)}
                  className={`px-2.5 py-1 text-xs font-mono tabular-nums ${
                    isActive ? 'pm-btn-primary' : 'pm-btn pm-btn-ghost'
                  }`}
                >
                  {formatT(f.t)}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              aria-label="Coordenada del nuevo estado"
              type="number"
              step="any"
              min={axis.min}
              max={axis.max}
              value={newFrameT}
              onChange={(e) => setNewFrameT(e.target.value)}
              className="w-20 pm-input px-2 py-1 text-xs font-mono tabular-nums"
            />
            <button
              type="button"
              onClick={() => {
                const val = parseFloat(newFrameT);
                if (Number.isFinite(val)) onAddFrame(val);
              }}
              className="pm-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              Estado
            </button>
            <button
              type="button"
              disabled={activeSection.frames.length <= 1}
              onClick={onDeleteFrame}
              title="Eliminar estado activo"
              aria-label="Eliminar estado activo"
              className="pm-btn-danger p-1.5 disabled:opacity-35"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: 4th Dimension (Secciones 4D / Eje W) */}
      <div className="pt-2.5 border-t space-y-2" style={{ borderColor: 'var(--pm-line)' }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold mr-1">
              Secciones 4D ({sections.length}):
            </span>
            {sortedSections.map((sec) => {
              const isCurrent = sec.id === activeSection.id;
              if (editingNameId === sec.id) {
                return (
                  <input
                    key={sec.id}
                    autoFocus
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={() => {
                      if (draftName.trim()) onRenameSection4D(sec.id, draftName.trim());
                      setEditingNameId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        if (draftName.trim()) onRenameSection4D(sec.id, draftName.trim());
                        setEditingNameId(null);
                      } else if (e.key === 'Escape') {
                        setEditingNameId(null);
                      }
                    }}
                    className="w-28 pm-input px-2 py-0.5 text-xs"
                  />
                );
              }
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onSelectSection(sec.id)}
                  onDoubleClick={() => {
                    setEditingNameId(sec.id);
                    setDraftName(sec.name);
                  }}
                  title="Clic para abrir · Doble clic para renombrar"
                  className={`px-2.5 py-1 text-xs ${
                    isCurrent ? 'pm-btn-primary' : 'pm-btn pm-btn-ghost'
                  }`}
                >
                  <span className="font-mono text-[10.5px] opacity-80 mr-1">
                    W{sec.w}
                  </span>
                  {sec.name}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onAddSection4D}
              data-testid="add-section-4d"
              className="pm-btn inline-flex items-center gap-1 px-2.5 py-1 text-xs border-dashed"
            >
              <Plus className="w-3.5 h-3.5" />
              Añadir sección 4D
            </button>
            <button
              type="button"
              onClick={() => onDuplicateSection4D(activeSection.id)}
              title="Duplicar sección 4D actual"
              aria-label="Duplicar sección 4D actual"
              className="pm-btn pm-btn-ghost p-1.5"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={sections.length <= 1}
              onClick={() => onDeleteSection4D(activeSection.id)}
              title="Eliminar sección 4D actual"
              aria-label="Eliminar sección 4D actual"
              className="pm-btn-danger p-1.5 disabled:opacity-35"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={axis4D.interpolate4D}
                disabled={sections.length < 2}
                onChange={(e) => onToggleInterpolate4D(e.target.checked)}
                className="accent-cyan-500"
              />
              Interpolar en 4D (W)
            </label>
            {axis4D.interpolate4D && sections.length >= 2 && (
              <label className="flex items-center gap-1.5 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={axis4D.cyclic4D}
                  onChange={(e) => onToggleCyclic4D(e.target.checked)}
                  className="accent-cyan-500"
                />
                4D cíclico
              </label>
            )}
          </div>
        </div>

        {axis4D.interpolate4D && sections.length >= 2 && (
          <div className="flex items-center gap-3">
            <span
              className="text-xs font-mono tabular-nums whitespace-nowrap"
              style={{ color: 'var(--pm-accent)' }}
            >
              W = {currentW.toFixed(2)}
            </span>
            <LiveRange
              ariaLabel="Deslizador de dimensión 4D W"
              testId="slider-4d-w"
              min={wMin}
              max={wMax}
              step={0.02}
              value={Math.max(wMin, Math.min(wMax, currentW))}
              onChange={onChangeW}
              className="flex-1"
            />
          </div>
        )}
      </div>
    </div>
  );
};
