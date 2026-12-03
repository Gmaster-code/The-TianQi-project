import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FileUp, X } from 'lucide-react';
import { generateExport } from '../math/exporter';
import type {
  Axis4DConfig,
  AxisConfig,
  ExportDataType,
  ExportFormat,
  ExportOptions,
  ExportScope,
  PolyMathProject,
  Section4D,
  SolverConfig,
} from '../types/polymath';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  project: PolyMathProject;
  sections: Section4D[];
  activeSectionId: string;
  currentW: number;
  currentT: number;
  axis: AxisConfig;
  axis4D: Axis4DConfig;
  nx: number;
  ny: number;
  solver: SolverConfig;
  onImportProject: (proj: PolyMathProject) => void;
}

const DATA_TYPES: Array<{ id: ExportDataType; label: string }> = [
  { id: 'int8_t', label: 'int8_t (-128..127)' },
  { id: 'uint8_t', label: 'uint8_t (0..255)' },
  { id: 'int16_t', label: 'int16_t (-32768..32767)' },
  { id: 'uint16_t', label: 'uint16_t (0..65535)' },
  { id: 'int32_t', label: 'int32_t' },
  { id: 'uint32_t', label: 'uint32_t' },
  { id: 'float', label: 'float (32-bit decimal)' },
  { id: 'double', label: 'double (64-bit decimal)' },
];

const FORMATS: Array<{ id: ExportFormat; label: string }> = [
  { id: 'brackets_only', label: 'Solo corchetes [ [ ... ] ] (sin nada más)' },
  { id: 'braces_only', label: 'Solo llaves { { ... } } (sin nada más)' },
  { id: 'c_header', label: 'Cabecera C / C++ (.h)' },
  { id: 'json', label: 'JSON (.json)' },
  { id: 'csv', label: 'CSV separado por comas (.csv)' },
  { id: 'tsv', label: 'TSV separado por tabuladores (.tsv)' },
  { id: 'numpy', label: 'Python / NumPy (.py)' },
  { id: 'matlab', label: 'MATLAB / Octave (.m)' },
];

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  project,
  sections,
  activeSectionId,
  currentW,
  currentT,
  axis,
  axis4D,
  nx,
  ny,
  solver,
  onImportProject,
}) => {
  const defaultSamples = Math.max(
    1,
    Math.round((axis.max - axis.min) / Math.max(1e-6, axis.step)) + 1
  );

  const [options, setOptions] = useState<ExportOptions>({
    dataType: 'float',
    format: 'brackets_only',
    scope: 'current_2d',
    decimals: 3,
    variableName: 'M',
    timelineSamples: Math.min(256, defaultSamples),
  });
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const result = useMemo(() => {
    if (!open) return null;
    return generateExport(
      sections,
      activeSectionId,
      currentW,
      currentT,
      axis,
      axis4D,
      nx,
      ny,
      solver,
      options
    );
  }, [
    open,
    sections,
    activeSectionId,
    currentW,
    currentT,
    axis,
    axis4D,
    nx,
    ny,
    solver,
    options,
  ]);

  if (!open || !result) return null;

  const previewText =
    result.text.length > 14000
      ? result.text.slice(0, 14000) +
        `\n\n... [vista previa recortada: ${result.totalValues.toLocaleString()} valores en total]`
      : result.text;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(result.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleDownload = () => {
    const blob = new Blob([result.text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `polymath_${options.scope}.${result.extension}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveProject = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'polymath_proyecto.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleUploadProject = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as PolyMathProject;
        if (!parsed || !Array.isArray(parsed.sections) || !parsed.nx || !parsed.ny) {
          throw new Error('Estructura inválida');
        }
        onImportProject(parsed);
        onClose();
      } catch {
        setImportError('El archivo no es un proyecto PolyMath JSON válido.');
      }
    };
    reader.readAsText(file);
  };

  const isDecimal = options.dataType === 'float' || options.dataType === 'double';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Exportar y guardar proyecto"
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col pm-panel overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b pm-subhead">
          <div>
            <h2 className="text-base font-semibold">
              Exportar matrices, tensores 4D y proyecto
            </h2>
            <p className="text-xs" style={{ color: 'var(--pm-muted)' }}>
              {nx} × {ny} · {sections.length} {sections.length === 1 ? 'sección 4D' : 'secciones 4D'} · {result.totalValues.toLocaleString()} valores totales
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar exportación"
            className="pm-btn pm-btn-ghost p-1.5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-5 space-y-3.5">
            <div>
              <label
                htmlFor="exp-scope"
                className="block text-xs font-medium mb-1"
                style={{ color: 'var(--pm-muted)' }}
              >
                Alcance dimensional
              </label>
              <select
                id="exp-scope"
                value={options.scope}
                onChange={(e) =>
                  setOptions({ ...options, scope: e.target.value as ExportScope })
                }
                className="w-full pm-input px-2.5 py-1.5 text-xs"
              >
                <option value="current_2d">Matriz 2D actual [{ny}][{nx}]</option>
                <option value="timeline_3d">Secuencia 3D del eje actual [{options.timelineSamples}][{ny}][{nx}]</option>
                <option value="tensor_4d">Tensor 4D completo [{sections.length}][{options.timelineSamples}][{ny}][{nx}]</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="exp-format"
                className="block text-xs font-medium mb-1"
                style={{ color: 'var(--pm-muted)' }}
              >
                Formato de salida
              </label>
              <select
                id="exp-format"
                value={options.format}
                onChange={(e) =>
                  setOptions({ ...options, format: e.target.value as ExportFormat })
                }
                className="w-full pm-input px-2.5 py-1.5 text-xs"
              >
                {FORMATS.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="exp-datatype"
                className="block text-xs font-medium mb-1"
                style={{ color: 'var(--pm-muted)' }}
              >
                Tipo de dato
              </label>
              <select
                id="exp-datatype"
                value={options.dataType}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    dataType: e.target.value as ExportDataType,
                  })
                }
                className="w-full pm-input px-2.5 py-1.5 text-xs"
              >
                {DATA_TYPES.map((dt) => (
                  <option key={dt.id} value={dt.id}>
                    {dt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="exp-decimals"
                  className="block text-xs font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Decimales
                </label>
                <input
                  id="exp-decimals"
                  type="number"
                  min={0}
                  max={8}
                  disabled={!isDecimal}
                  value={options.decimals}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      decimals: Math.max(0, Math.min(8, Number(e.target.value) || 0)),
                    })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs font-mono tabular-nums disabled:opacity-40"
                />
              </div>

              <div>
                <label
                  htmlFor="exp-varname"
                  className="block text-xs font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Nombre variable
                </label>
                <input
                  id="exp-varname"
                  type="text"
                  disabled={
                    options.format === 'brackets_only' ||
                    options.format === 'braces_only' ||
                    options.format === 'json' ||
                    options.format === 'csv' ||
                    options.format === 'tsv'
                  }
                  value={options.variableName}
                  onChange={(e) =>
                    setOptions({ ...options, variableName: e.target.value })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs font-mono disabled:opacity-40"
                />
              </div>
            </div>

            {options.scope !== 'current_2d' && (
              <div>
                <label
                  htmlFor="exp-samples"
                  className="block text-xs font-medium mb-1"
                  style={{ color: 'var(--pm-muted)' }}
                >
                  Muestras del eje ({axis.label})
                </label>
                <input
                  id="exp-samples"
                  type="number"
                  min={1}
                  max={512}
                  value={options.timelineSamples}
                  onChange={(e) =>
                    setOptions({
                      ...options,
                      timelineSamples: Math.max(
                        1,
                        Math.min(512, Math.round(Number(e.target.value) || 1))
                      ),
                    })
                  }
                  className="w-full pm-input px-2.5 py-1.5 text-xs font-mono tabular-nums"
                />
              </div>
            )}

            {result.clippedCount > 0 && result.bounds && (
              <div className="rounded border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                Aviso: {result.clippedCount.toLocaleString()} valores exceden el rango de{' '}
                <code className="font-mono">{options.dataType}</code> [{result.bounds[0]},{' '}
                {result.bounds[1]}] y fueron recortados. Usa <code className="font-mono">float</code> o{' '}
                <code className="font-mono">int32_t</code> si necesitas el rango completo.
              </div>
            )}

            <div className="pt-2 border-t space-y-2" style={{ borderColor: 'var(--pm-line)' }}>
              <div className="text-xs font-medium">
                Proyecto completo (editable)
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleSaveProject}
                  className="flex-1 pm-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Guardar .json
                </button>
                <label className="flex-1 pm-btn inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer">
                  <FileUp className="w-3.5 h-3.5" />
                  Cargar .json
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={handleUploadProject}
                    className="hidden"
                  />
                </label>
              </div>
              {importError && (
                <p className="text-xs text-rose-500">{importError}</p>
              )}
            </div>
          </div>

          <div className="md:col-span-7 flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-xs font-medium" style={{ color: 'var(--pm-muted)' }}>
                Vista previa de salida
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="pm-btn inline-flex items-center gap-1.5 px-3 py-1 text-xs"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="pm-btn-primary inline-flex items-center gap-1.5 px-3 py-1 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Descargar .{result.extension}
                </button>
              </div>
            </div>
            <pre
              data-testid="export-preview"
              className="flex-1 p-3 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#070B12] text-[11.5px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 overflow-auto max-h-[420px] whitespace-pre"
            >
              {previewText}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
