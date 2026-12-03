import React, { useState } from 'react';
import { Check, Copy, Palette, RotateCcw, Sparkles, Type, Upload, X } from 'lucide-react';
import {
  defaultUiTheme,
  UI_FONT_STACKS,
  UI_THEME_PRESETS,
} from '../math/uiThemes';
import type {
  UiBgStyle,
  UiBtnShape,
  UiBtnStyle,
  UiDensity,
  UiThemeConfig,
} from '../types/polymath';
import { LiveRange } from './LiveRange';

interface ThemeCustomizerModalProps {
  open: boolean;
  onClose: () => void;
  theme: UiThemeConfig;
  onChangeTheme: (next: UiThemeConfig) => void;
  onNotify?: (msg: string) => void;
}

type CustomizerTab = 'buttons' | 'background' | 'glass' | 'typography';

export const ThemeCustomizerModal: React.FC<ThemeCustomizerModalProps> = ({
  open,
  onClose,
  theme,
  onChangeTheme,
  onNotify,
}) => {
  const [tab, setTab] = useState<CustomizerTab>('buttons');
  const [copied, setCopied] = useState(false);
  const [pasteMode, setPasteMode] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [pasteErr, setPasteErr] = useState<string | null>(null);

  if (!open) return null;

  const update = (patch: Partial<UiThemeConfig>) => {
    onChangeTheme({ ...theme, ...patch });
  };

  const applyPreset = (presetId: string) => {
    const found = UI_THEME_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    onChangeTheme({
      ...theme,
      preset: found.id,
      ...found.values,
    });
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(theme, null, 2));
      setCopied(true);
      onNotify?.('Tema copiado al portapapeles');
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setPasteMode(true);
      setPasteText(JSON.stringify(theme, null, 2));
    }
  };

  const handleImportJson = () => {
    setPasteErr(null);
    try {
      const parsed = JSON.parse(pasteText) as Partial<UiThemeConfig>;
      if (!parsed || typeof parsed !== 'object' || !parsed.bg1 || !parsed.btn1) {
        throw new Error('Invalid');
      }
      onChangeTheme({ ...defaultUiTheme(), ...parsed });
      setPasteMode(false);
      setPasteText('');
      onNotify?.('Tema importado correctamente');
    } catch {
      setPasteErr('El JSON no tiene un formato de tema válido.');
    }
  };

  return (
    <div
      className="fixed inset-y-0 right-0 z-50 w-full max-w-[420px] p-3 pointer-events-none flex flex-col justify-center"
      role="dialog"
      aria-label="Ventana de personalización visual"
    >
      <div className="pm-panel pointer-events-auto flex flex-col max-h-[94vh] overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b pm-subhead flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4" style={{ color: 'var(--pm-accent)' }} />
            <div>
              <h2 className="text-sm font-semibold">Personalizar interfaz</h2>
              <p className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                Botones, paletas, fondo, cristal y tipografía en tiempo real
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de personalizar"
            className="pm-btn pm-btn-ghost p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Preset Strip */}
        <div className="px-4 pt-3 pb-2 border-b" style={{ borderColor: 'var(--pm-line)' }}>
          <div className="text-[11px] font-medium mb-2" style={{ color: 'var(--pm-muted)' }}>
            Paletas rápidas de estudio
          </div>
          <div className="grid grid-cols-4 gap-1.5">
            {UI_THEME_PRESETS.map((p) => {
              const active = theme.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`pm-btn pm-btn-ghost px-2 py-1.5 text-[11px] flex flex-col items-center gap-1 ${
                    active ? 'ring-1 ring-[var(--pm-accent)]' : ''
                  }`}
                >
                  <span
                    className="w-full h-2.5 rounded-full border border-white/20"
                    style={{
                      background: `linear-gradient(135deg, ${p.values.btn1}, ${p.values.btn2})`,
                    }}
                  />
                  <span className="truncate w-full text-center">{p.label.split(' ')[0]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Tabs */}
        <div
          className="grid grid-cols-4 gap-1 p-1.5 mx-4 mt-3 rounded-lg"
          style={{ background: 'var(--pm-panel2)' }}
        >
          {(
            [
              ['buttons', 'Botones'],
              ['background', 'Fondo'],
              ['glass', 'Cristal'],
              ['typography', 'Fuentes'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              data-testid={`theme-tab-${id}`}
              onClick={() => setTab(id)}
              className={`px-2 py-1.5 text-xs rounded-md font-medium transition-colors ${
                tab === id ? 'pm-btn-primary' : 'hover:opacity-90'
              }`}
              style={tab === id ? undefined : { color: 'var(--pm-muted)' }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-3.5 flex-1">
          {tab === 'buttons' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="cust-btn-style"
                  className="block text-[11px] font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Estilo de botones
                </label>
                <select
                  id="cust-btn-style"
                  data-testid="select-btn-style"
                  value={theme.btnStyle}
                  onChange={(e) =>
                    update({ btnStyle: e.target.value as UiBtnStyle })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                >
                  <option value="gradient">Degradado en botones principales</option>
                  <option value="all">Degradado en todos los botones</option>
                  <option value="solid">Color sólido plano</option>
                  <option value="outline">Contorno degradado</option>
                  <option value="glass">Cristal translúcido</option>
                </select>
              </div>

              <div>
                <label
                  className="block text-[11px] font-medium mb-1.5"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Forma de los botones
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      ['pill', 'Píldora'],
                      ['round', 'Redonda'],
                      ['soft', 'Suave'],
                      ['square', 'Recta'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => update({ btnShape: id as UiBtnShape })}
                      className={`px-2 py-1.5 text-xs ${
                        theme.btnShape === id
                          ? 'pm-btn-primary'
                          : 'pm-btn pm-btn-ghost'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Color 1 (o Sólido)
                  </label>
                  <input
                    type="color"
                    value={theme.btn1}
                    onChange={(e) => update({ btn1: e.target.value })}
                    className="w-full h-9 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Color 2 (Degradado)
                  </label>
                  <input
                    type="color"
                    value={theme.btn2}
                    onChange={(e) => update({ btn2: e.target.value })}
                    className="w-full h-9 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
              </div>

              <LiveRange
                label="Ángulo del degradado"
                valueText={`${theme.btnAngle}°`}
                min={0}
                max={360}
                step={5}
                value={theme.btnAngle}
                onChange={(v) => update({ btnAngle: v })}
              />

              {/* Live Button Preview */}
              <div
                className="p-3 rounded-lg border space-y-2"
                style={{
                  background: 'var(--pm-panel2)',
                  borderColor: 'var(--pm-line)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--pm-muted)' }}>
                  Vista previa interactiva de botones
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="pm-btn-primary px-3 py-1.5 text-xs">
                    Principal
                  </button>
                  <button type="button" className="pm-btn px-3 py-1.5 text-xs">
                    Secundario
                  </button>
                  <button type="button" className="pm-btn-danger px-3 py-1.5 text-xs">
                    Peligro
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'background' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="cust-bg-style"
                  className="block text-[11px] font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Estilo de fondo
                </label>
                <select
                  id="cust-bg-style"
                  data-testid="select-bg-style"
                  value={theme.bgStyle}
                  onChange={(e) =>
                    update({ bgStyle: e.target.value as UiBgStyle })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                >
                  <option value="aurora">Aurora (luces orgánicas suaves)</option>
                  <option value="mesh">Malla técnica geométrica</option>
                  <option value="radial">Degradado radial focal</option>
                  <option value="grad">Degradado lineal</option>
                  <option value="flat">Plano sólido</option>
                </select>
              </div>

              <label className="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={theme.bgAnim}
                  onChange={(e) => update({ bgAnim: e.target.checked })}
                  className="accent-cyan-500"
                />
                <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--pm-accent)' }} />
                Fondo Aurora animado suavemente
              </label>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Fondo A
                  </label>
                  <input
                    type="color"
                    value={theme.bg1}
                    onChange={(e) => update({ bg1: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Fondo B
                  </label>
                  <input
                    type="color"
                    value={theme.bg2}
                    onChange={(e) => update({ bg2: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Fondo C
                  </label>
                  <input
                    type="color"
                    value={theme.bg3}
                    onChange={(e) => update({ bg3: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Acento 1
                  </label>
                  <input
                    type="color"
                    value={theme.accent}
                    onChange={(e) => update({ accent: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Acento 2
                  </label>
                  <input
                    type="color"
                    value={theme.accent2}
                    onChange={(e) => update({ accent2: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Texto
                  </label>
                  <input
                    type="color"
                    value={theme.text}
                    onChange={(e) => update({ text: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Fondo Lienzo 2D/3D
                  </label>
                  <input
                    type="color"
                    value={theme.canvasBg}
                    onChange={(e) => update({ canvasBg: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
                <div>
                  <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                    Malla / Aristas 3D
                  </label>
                  <input
                    type="color"
                    value={theme.wireColor}
                    onChange={(e) => update({ wireColor: e.target.value })}
                    className="w-full h-8 rounded cursor-pointer pm-input p-0.5"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'glass' && (
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] mb-1" style={{ color: 'var(--pm-muted)' }}>
                  Color base de los paneles
                </label>
                <input
                  type="color"
                  value={theme.panel}
                  onChange={(e) => update({ panel: e.target.value })}
                  className="w-full h-9 rounded cursor-pointer pm-input p-0.5"
                />
              </div>

              <LiveRange
                label="Opacidad de paneles"
                valueText={`${Math.round(theme.panelAlpha * 100)}%`}
                min={20}
                max={100}
                step={2}
                value={Math.round(theme.panelAlpha * 100)}
                onChange={(v) => update({ panelAlpha: v / 100 })}
              />

              <LiveRange
                label="Desenfoque cristal (Blur)"
                valueText={`${theme.blur}px`}
                min={0}
                max={36}
                step={1}
                value={theme.blur}
                onChange={(v) => update({ blur: v })}
              />

              <LiveRange
                label="Redondeo de esquinas"
                valueText={`${theme.radius}px`}
                min={0}
                max={28}
                step={1}
                value={theme.radius}
                onChange={(v) => update({ radius: v })}
              />

              <div>
                <label
                  htmlFor="cust-density"
                  className="block text-[11px] mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Densidad de interfaz
                </label>
                <select
                  id="cust-density"
                  value={theme.density}
                  onChange={(e) =>
                    update({ density: e.target.value as UiDensity })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                >
                  <option value="compact">Compacta</option>
                  <option value="normal">Normal</option>
                  <option value="roomy">Amplia</option>
                </select>
              </div>
            </div>
          )}

          {tab === 'typography' && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="cust-font-body"
                  className="flex items-center gap-1.5 text-[11px] font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  <Type className="w-3.5 h-3.5" />
                  Fuente principal (interfaz)
                </label>
                <select
                  id="cust-font-body"
                  data-testid="select-font-body"
                  value={theme.fontBody}
                  onChange={(e) => update({ fontBody: e.target.value })}
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                >
                  {Object.entries(UI_FONT_STACKS).map(([k, f]) => (
                    <option key={k} value={k}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cust-font-head"
                  className="block text-[11px] font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Fuente de títulos
                </label>
                <select
                  id="cust-font-head"
                  value={theme.fontHead}
                  onChange={(e) => update({ fontHead: e.target.value })}
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                >
                  <option value="igual">Igual que el texto</option>
                  {Object.entries(UI_FONT_STACKS).map(([k, f]) => (
                    <option key={k} value={k}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cust-font-custom"
                  className="block text-[11px] font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Fuente local personalizada (opcional)
                </label>
                <input
                  id="cust-font-custom"
                  type="text"
                  placeholder="Ej. Montserrat, Poppins, Fira Sans..."
                  value={theme.fontCustom}
                  onChange={(e) => update({ fontCustom: e.target.value })}
                  className="w-full pm-input px-2.5 py-1.5 text-xs"
                />
              </div>

              <LiveRange
                label="Tamaño de texto base"
                valueText={`${theme.fontSize}px`}
                min={12}
                max={18}
                step={1}
                value={theme.fontSize}
                onChange={(v) => update({ fontSize: v })}
              />
            </div>
          )}

          {pasteMode && (
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--pm-line)' }}>
              <textarea
                rows={4}
                placeholder="Pega aquí el JSON del tema..."
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                className="w-full pm-input p-2 text-[11px] font-mono"
              />
              {pasteErr && <p className="text-xs text-rose-400">{pasteErr}</p>}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleImportJson}
                  className="pm-btn-primary flex-1 py-1.5 text-xs"
                >
                  Aplicar JSON
                </button>
                <button
                  type="button"
                  onClick={() => setPasteMode(false)}
                  className="pm-btn pm-btn-ghost px-3 py-1.5 text-xs"
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div
          className="px-4 py-3 border-t flex flex-wrap gap-2"
          style={{ borderColor: 'var(--pm-line)', background: 'var(--pm-head)' }}
        >
          <button
            type="button"
            onClick={() => {
              onChangeTheme(defaultUiTheme());
              onNotify?.('Tema restablecido');
            }}
            className="pm-btn pm-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Restablecer
          </button>
          <button
            type="button"
            onClick={handleCopyJson}
            className="pm-btn pm-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            Copiar tema
          </button>
          <button
            type="button"
            onClick={() => setPasteMode((m) => !m)}
            className="pm-btn pm-btn-ghost inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs ml-auto"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar
          </button>
        </div>
      </div>
    </div>
  );
};
