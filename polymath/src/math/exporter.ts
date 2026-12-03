import type {
  Axis4DConfig,
  AxisConfig,
  ExportDataType,
  ExportOptions,
  Section4D,
  SolverConfig,
} from '../types/polymath';
import { clamp, eval4DSurface, evalTimelineSurface } from './surfaceSolver';

export interface ExportResult {
  text: string;
  extension: string;
  clippedCount: number;
  totalValues: number;
  bounds: [number, number] | null;
}

const INT_BOUNDS: Record<
  Exclude<ExportDataType, 'float' | 'double'>,
  [number, number]
> = {
  int8_t: [-128, 127],
  uint8_t: [0, 255],
  int16_t: [-32768, 32767],
  uint16_t: [0, 65535],
  int32_t: [-2147483648, 2147483647],
  uint32_t: [0, 4294967295],
};

function isIntegerType(dt: ExportDataType): boolean {
  return dt !== 'float' && dt !== 'double';
}

function formatValue(
  raw: number,
  dataType: ExportDataType,
  decimals: number,
  tracker: { clipped: number }
): string {
  if (isIntegerType(dataType)) {
    const [lo, hi] = INT_BOUNDS[dataType as Exclude<ExportDataType, 'float' | 'double'>];
    const rounded = Math.round(raw);
    if (rounded < lo || rounded > hi) tracker.clipped++;
    return String(clamp(rounded, lo, hi));
  }
  const fixed = Number(raw.toFixed(clamp(decimals, 0, 8)));
  if (dataType === 'float') {
    const s = String(fixed);
    return s.includes('.') ? `${s}f` : `${s}.0f`;
  }
  return String(fixed);
}

function formatNumPlain(
  raw: number,
  dataType: ExportDataType,
  decimals: number,
  tracker: { clipped: number }
): string {
  if (isIntegerType(dataType)) {
    const [lo, hi] = INT_BOUNDS[dataType as Exclude<ExportDataType, 'float' | 'double'>];
    const rounded = Math.round(raw);
    if (rounded < lo || rounded > hi) tracker.clipped++;
    return String(clamp(rounded, lo, hi));
  }
  return String(Number(raw.toFixed(clamp(decimals, 0, 8))));
}

function matrixToNestedArrays(
  z: Float64Array,
  nx: number,
  ny: number,
  dataType: ExportDataType,
  decimals: number,
  tracker: { clipped: number }
): number[][] {
  const rows: number[][] = [];
  const isInt = isIntegerType(dataType);
  for (let y = 0; y < ny; y++) {
    const row: number[] = [];
    for (let x = 0; x < nx; x++) {
      const v = z[y * nx + x];
      if (isInt) {
        const [lo, hi] = INT_BOUNDS[dataType as Exclude<ExportDataType, 'float' | 'double'>];
        const r = Math.round(v);
        if (r < lo || r > hi) tracker.clipped++;
        row.push(clamp(r, lo, hi));
      } else {
        row.push(Number(v.toFixed(clamp(decimals, 0, 8))));
      }
    }
    rows.push(row);
  }
  return rows;
}

function render2DBody(
  z: Float64Array,
  nx: number,
  ny: number,
  open: string,
  close: string,
  dataType: ExportDataType,
  decimals: number,
  tracker: { clipped: number },
  useFloatSuffix: boolean,
  indent = '  '
): string {
  const rows: string[] = [];
  for (let y = 0; y < ny; y++) {
    const vals: string[] = [];
    for (let x = 0; x < nx; x++) {
      const raw = z[y * nx + x];
      vals.push(
        useFloatSuffix
          ? formatValue(raw, dataType, decimals, tracker)
          : formatNumPlain(raw, dataType, decimals, tracker)
      );
    }
    rows.push(`${indent}${open}${vals.join(', ')}${close}`);
  }
  return `${open}\n${rows.join(',\n')}\n${close}`;
}

export function generateExport(
  sections: Section4D[],
  activeSectionId: string,
  currentW: number,
  currentT: number,
  axis: AxisConfig,
  axis4D: Axis4DConfig,
  nx: number,
  ny: number,
  solver: SolverConfig,
  options: ExportOptions
): ExportResult {
  const tracker = { clipped: 0 };
  const safeName = (options.variableName || 'M').replace(/[^a-zA-Z0-9_]/g, '_') || 'M';
  const sortedSections = [...sections].sort((a, b) => a.w - b.w);
  const activeSec =
    sortedSections.find((s) => s.id === activeSectionId) ?? sortedSections[0];

  const nt = Math.max(1, Math.round(options.timelineSamples || 24));
  const tValues: number[] = [];
  for (let k = 0; k < nt; k++) {
    if (nt === 1) {
      tValues.push(currentT);
    } else {
      const u = axis.cyclic ? k / nt : k / (nt - 1);
      const span = axis.cyclic
        ? axis.max - axis.min + (axis.step > 0 ? axis.step : 1)
        : axis.max - axis.min;
      tValues.push(axis.min + u * span);
    }
  }

  let slices: Float64Array[][] = [];
  if (options.scope === 'current_2d') {
    slices = [
      [eval4DSurface(sections, activeSectionId, currentW, currentT, axis, axis4D, nx, ny, solver)],
    ];
  } else if (options.scope === 'timeline_3d') {
    slices = [
      tValues.map((t) =>
        evalTimelineSurface(activeSec?.frames ?? [], t, axis, nx, ny, solver)
      ),
    ];
  } else {
    slices = sortedSections.map((sec) =>
      tValues.map((t) => evalTimelineSurface(sec.frames, t, axis, nx, ny, solver))
    );
  }

  const totalValues = slices.reduce(
    (acc, sec) => acc + sec.length * nx * ny,
    0
  );

  const bounds = isIntegerType(options.dataType)
    ? INT_BOUNDS[options.dataType as Exclude<ExportDataType, 'float' | 'double'>]
    : null;

  let text = '';
  let extension = 'txt';

  switch (options.format) {
    case 'brackets_only':
    case 'braces_only': {
      const open = options.format === 'brackets_only' ? '[' : '{';
      const close = options.format === 'brackets_only' ? ']' : '}';
      extension = 'txt';
      if (options.scope === 'current_2d') {
        text = render2DBody(
          slices[0][0],
          nx,
          ny,
          open,
          close,
          options.dataType,
          options.decimals,
          tracker,
          false,
          '  '
        );
      } else if (options.scope === 'timeline_3d') {
        const items = slices[0].map((mat) =>
          render2DBody(
            mat,
            nx,
            ny,
            open,
            close,
            options.dataType,
            options.decimals,
            tracker,
            false,
            '    '
          )
        );
        text = `${open}\n${items.join(',\n')}\n${close}`;
      } else {
        const secs = slices.map((sec) => {
          const mats = sec.map((mat) =>
            render2DBody(
              mat,
              nx,
              ny,
              open,
              close,
              options.dataType,
              options.decimals,
              tracker,
              false,
              '      '
            )
          );
          return `  ${open}\n${mats.join(',\n')}\n  ${close}`;
        });
        text = `${open}\n${secs.join(',\n')}\n${close}`;
      }
      break;
    }

    case 'c_header': {
      extension = 'h';
      const needsStdint = isIntegerType(options.dataType);
      const header = `#pragma once\n${needsStdint ? '#include <stdint.h>\n' : ''}`;
      if (options.scope === 'current_2d') {
        const body = render2DBody(
          slices[0][0],
          nx,
          ny,
          '{',
          '}',
          options.dataType,
          options.decimals,
          tracker,
          true,
          '  '
        );
        text = `${header}const ${options.dataType} ${safeName}[${ny}][${nx}] = ${body};\n`;
      } else if (options.scope === 'timeline_3d') {
        const items = slices[0].map((mat) =>
          render2DBody(
            mat,
            nx,
            ny,
            '{',
            '}',
            options.dataType,
            options.decimals,
            tracker,
            true,
            '    '
          )
        );
        text = `${header}const ${options.dataType} ${safeName}[${slices[0].length}][${ny}][${nx}] = {\n${items.join(',\n')}\n};\n`;
      } else {
        const secs = slices.map((sec) => {
          const mats = sec.map((mat) =>
            render2DBody(
              mat,
              nx,
              ny,
              '{',
              '}',
              options.dataType,
              options.decimals,
              tracker,
              true,
              '      '
            )
          );
          return `  {\n${mats.join(',\n')}\n  }`;
        });
        text = `${header}const ${options.dataType} ${safeName}[${slices.length}][${nt}][${ny}][${nx}] = {\n${secs.join(',\n')}\n};\n`;
      }
      break;
    }

    case 'json': {
      extension = 'json';
      if (options.scope === 'current_2d') {
        text = JSON.stringify(
          matrixToNestedArrays(
            slices[0][0],
            nx,
            ny,
            options.dataType,
            options.decimals,
            tracker
          ),
          null,
          2
        );
      } else if (options.scope === 'timeline_3d') {
        text = JSON.stringify(
          slices[0].map((m) =>
            matrixToNestedArrays(m, nx, ny, options.dataType, options.decimals, tracker)
          ),
          null,
          2
        );
      } else {
        text = JSON.stringify(
          slices.map((sec) =>
            sec.map((m) =>
              matrixToNestedArrays(
                m,
                nx,
                ny,
                options.dataType,
                options.decimals,
                tracker
              )
            )
          ),
          null,
          2
        );
      }
      break;
    }

    case 'csv':
    case 'tsv': {
      extension = options.format;
      const sep = options.format === 'csv' ? ',' : '\t';
      const chunks: string[] = [];
      slices.forEach((sec, wi) => {
        sec.forEach((mat, ti) => {
          if (slices.length > 1 || sec.length > 1) {
            chunks.push(`# W=${sortedSections[wi]?.w ?? wi} T=${Number(tValues[ti].toFixed(3))}`);
          }
          for (let y = 0; y < ny; y++) {
            const row: string[] = [];
            for (let x = 0; x < nx; x++) {
              row.push(
                formatNumPlain(
                  mat[y * nx + x],
                  options.dataType,
                  options.decimals,
                  tracker
                )
              );
            }
            chunks.push(row.join(sep));
          }
        });
      });
      text = chunks.join('\n');
      break;
    }

    case 'numpy': {
      extension = 'py';
      const npTypeMap: Record<ExportDataType, string> = {
        int8_t: 'np.int8',
        uint8_t: 'np.uint8',
        int16_t: 'np.int16',
        uint16_t: 'np.uint16',
        int32_t: 'np.int32',
        uint32_t: 'np.uint32',
        float: 'np.float32',
        double: 'np.float64',
      };
      const inner =
        options.scope === 'current_2d'
          ? render2DBody(
              slices[0][0],
              nx,
              ny,
              '[',
              ']',
              options.dataType,
              options.decimals,
              tracker,
              false,
              '  '
            )
          : options.scope === 'timeline_3d'
          ? `[\n${slices[0]
              .map((m) =>
                render2DBody(
                  m,
                  nx,
                  ny,
                  '[',
                  ']',
                  options.dataType,
                  options.decimals,
                  tracker,
                  false,
                  '    '
                )
              )
              .join(',\n')}\n]`
          : `[\n${slices
              .map(
                (sec) =>
                  `  [\n${sec
                    .map((m) =>
                      render2DBody(
                        m,
                        nx,
                        ny,
                        '[',
                        ']',
                        options.dataType,
                        options.decimals,
                        tracker,
                        false,
                        '      '
                      )
                    )
                    .join(',\n')}\n  ]`
              )
              .join(',\n')}\n]`;
      text = `import numpy as np\n\n${safeName} = np.array(${inner}, dtype=${npTypeMap[options.dataType]})\n`;
      break;
    }

    case 'matlab': {
      extension = 'm';
      if (options.scope === 'current_2d') {
        const rows: string[] = [];
        for (let y = 0; y < ny; y++) {
          const vals: string[] = [];
          for (let x = 0; x < nx; x++) {
            vals.push(
              formatNumPlain(
                slices[0][0][y * nx + x],
                options.dataType,
                options.decimals,
                tracker
              )
            );
          }
          rows.push(`  ${vals.join(' ')}`);
        }
        text = `${safeName} = [\n${rows.join(';\n')}\n];\n`;
      } else {
        const parts: string[] = [];
        slices.forEach((sec, wi) => {
          sec.forEach((mat, ti) => {
            const rows: string[] = [];
            for (let y = 0; y < ny; y++) {
              const vals: string[] = [];
              for (let x = 0; x < nx; x++) {
                vals.push(
                  formatNumPlain(
                    mat[y * nx + x],
                    options.dataType,
                    options.decimals,
                    tracker
                  )
                );
              }
              rows.push(`  ${vals.join(' ')}`);
            }
            const idxSuffix =
              options.scope === 'timeline_3d'
                ? `(:,:,${ti + 1})`
                : `(:,:,${ti + 1},${wi + 1})`;
            parts.push(`${safeName}${idxSuffix} = [\n${rows.join(';\n')}\n];`);
          });
        });
        text = parts.join('\n\n') + '\n';
      }
      break;
    }
  }

  return {
    text,
    extension,
    clippedCount: tracker.clipped,
    totalValues,
    bounds,
  };
}
