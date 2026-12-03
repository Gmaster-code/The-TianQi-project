import React, { useEffect, useRef, useState } from 'react';
import { buildLUT, getInkColors } from '../math/palettes';
import { clamp } from '../math/surfaceSolver';
import type { ControlPoint, DisplayConfig, NudgeAxis } from '../types/polymath';

interface Canvas2DProps {
  nx: number;
  ny: number;
  surface: Float64Array;
  points: ControlPoint[];
  border: number | null;
  selectedIdx: number;
  nudgeAxis: NudgeAxis;
  display: DisplayConfig;
  onSelectPoint: (idx: number, focusZ?: boolean) => void;
  onAddPoint: (pt: ControlPoint) => void;
  onMovePointStart: () => void;
  onMovePoint: (idx: number, x: number, y: number) => void;
  onDeletePoint: (idx: number) => void;
}

function niceStep(n: number): number {
  const raw = Math.max(n, 1) / 8;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const m = raw / p;
  return Math.max(
    1,
    Math.round((m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p)
  );
}

export const Canvas2D: React.FC<Canvas2DProps> = ({
  nx,
  ny,
  surface,
  points,
  border,
  selectedIdx,
  nudgeAxis,
  display,
  onSelectPoint,
  onAddPoint,
  onMovePointStart,
  onMovePoint,
  onDeletePoint,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const heatCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    idx: number;
    moved: boolean;
    undoSaved: boolean;
  }>({ idx: -1, moved: false, undoSaved: false });
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    z: number;
  } | null>(null);
  const [cursorStyle, setCursorStyle] = useState<'crosshair' | 'grab'>('crosshair');

  const getDims = () => {
    if (!display.realAspect) return { W: 2, H: 2 };
    const m = Math.max(nx - 1, ny - 1);
    return { W: (2 * (nx - 1)) / m, H: (2 * (ny - 1)) / m };
  };

  const getGeom = () => {
    const D = getDims();
    const s = 480 / Math.max(D.W, D.H);
    const pad = 34;
    const cw = Math.max(80, D.W * s);
    const ch = Math.max(80, D.H * s);
    return {
      pad,
      cw,
      ch,
      logicalW: Math.round(cw + 2 * pad),
      logicalH: Math.round(ch + 2 * pad),
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const g = getGeom();
    canvas.width = Math.round(g.logicalW * dpr);
    canvas.height = Math.round(g.logicalH * dpr);

    ctx.save();
    ctx.scale(dpr, dpr);

    const I = getInkColors(display.bgColor);
    const pad = g.pad;
    const sx = g.cw;
    const sy = g.ch;

    ctx.fillStyle = display.bgColor;
    ctx.fillRect(0, 0, g.logicalW, g.logicalH);

    // Heatmap
    if (display.heatmap && surface.length === nx * ny) {
      const lut = buildLUT(
        display.palette,
        display.palInvert,
        display.palBands,
        display.customColors
      );
      let mn = Infinity;
      let mx = -Infinity;
      for (let i = 0; i < surface.length; i++) {
        const v = surface[i];
        if (v < mn) mn = v;
        if (v > mx) mx = v;
      }
      const rg = mx - mn || 1;

      if (!heatCanvasRef.current) {
        heatCanvasRef.current = document.createElement('canvas');
      }
      const hc = heatCanvasRef.current;
      hc.width = nx;
      hc.height = ny;
      const hctx = hc.getContext('2d');
      if (hctx) {
        const img = hctx.createImageData(nx, ny);
        for (let y = 0; y < ny; y++) {
          for (let x = 0; x < nx; x++) {
            const c =
              lut[Math.round(clamp((surface[y * nx + x] - mn) / rg, 0, 1) * 255)];
            const o = (y * nx + x) * 4;
            img.data[o] = c[0];
            img.data[o + 1] = c[1];
            img.data[o + 2] = c[2];
            img.data[o + 3] = 255;
          }
        }
        hctx.putImageData(img, 0, 0);
        const cwid = sx / Math.max(1, nx - 1);
        const chei = sy / Math.max(1, ny - 1);
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad, pad, sx, sy);
        ctx.clip();
        ctx.imageSmoothingEnabled = true;
        ctx.globalAlpha = 0.92;
        ctx.drawImage(hc, pad - cwid / 2, pad - chei / 2, sx + cwid, sy + chei);
        ctx.restore();
      }

      // Contour isolines
      if (display.contours && mx - mn > 1e-6) {
        const levels = 10;
        ctx.save();
        ctx.beginPath();
        ctx.rect(pad, pad, sx, sy);
        ctx.clip();
        ctx.strokeStyle = I.contour;
        ctx.lineWidth = 1;
        for (let lv = 1; lv < levels; lv++) {
          const thr = mn + (lv / levels) * rg;
          ctx.beginPath();
          for (let y = 0; y < ny - 1; y++) {
            const y0 = pad + (y / (ny - 1)) * sy;
            const y1 = pad + ((y + 1) / (ny - 1)) * sy;
            for (let x = 0; x < nx - 1; x++) {
              const v0 = surface[y * nx + x];
              const v1 = surface[y * nx + (x + 1)];
              const v2 = surface[(y + 1) * nx + (x + 1)];
              const v3 = surface[(y + 1) * nx + x];
              const b0 = v0 >= thr ? 1 : 0;
              const b1 = v1 >= thr ? 1 : 0;
              const b2 = v2 >= thr ? 1 : 0;
              const b3 = v3 >= thr ? 1 : 0;
              const code = b0 | (b1 << 1) | (b2 << 2) | (b3 << 3);
              if (code === 0 || code === 15) continue;

              const x0 = pad + (x / (nx - 1)) * sx;
              const x1 = pad + ((x + 1) / (nx - 1)) * sx;
              const interp = (a: number, b: number, pa: number, pb: number) =>
                pa + ((thr - a) / (b - a || 1e-9)) * (pb - pa);

              const pts: Array<[number, number]> = [];
              if (b0 !== b1) pts.push([interp(v0, v1, x0, x1), y0]);
              if (b1 !== b2) pts.push([x1, interp(v1, v2, y0, y1)]);
              if (b2 !== b3) pts.push([interp(v3, v2, x0, x1), y1]);
              if (b3 !== b0) pts.push([x0, interp(v0, v3, y0, y1)]);
              if (pts.length >= 2) {
                ctx.moveTo(pts[0][0], pts[0][1]);
                ctx.lineTo(pts[1][0], pts[1][1]);
              }
            }
          }
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // Grid & Labels
    const step = niceStep(Math.max(nx, ny) - 1);
    ctx.lineWidth = 1;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    for (let i = 0; i <= nx - 1; i += step) {
      const x = pad + (sx * i) / (nx - 1);
      ctx.strokeStyle = I.grid;
      ctx.beginPath();
      ctx.moveTo(x, pad);
      ctx.lineTo(x, pad + sy);
      ctx.stroke();
      ctx.fillStyle = I.sub;
      ctx.textAlign = 'center';
      ctx.fillText(String(i), x, pad - 7);
    }
    for (let j = 0; j <= ny - 1; j += step) {
      const y = pad + (sy * j) / (ny - 1);
      ctx.strokeStyle = I.grid;
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.lineTo(pad + sx, y);
      ctx.stroke();
      ctx.fillStyle = I.sub;
      ctx.textAlign = 'right';
      ctx.fillText(String(j), pad - 6, y + 3);
    }

    // Border box
    ctx.strokeStyle = border !== null ? display.pointColor : I.edge;
    ctx.lineWidth = border !== null ? 2.5 : 1;
    ctx.strokeRect(pad, pad, sx, sy);

    ctx.fillStyle = I.sub;
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`X → ${nx}`, pad, 14);
    ctx.textAlign = 'right';
    ctx.fillText(`Y ↓ ${ny}`, g.logicalW - 8, g.logicalH - 10);
    if (border !== null) {
      ctx.fillStyle = display.pointColor;
      ctx.fillText(`Borde = ${border}`, g.logicalW - 8, 14);
    }

    // Control points
    ctx.textAlign = 'left';
    points.forEach((p, i) => {
      const x = pad + (p.x / Math.max(1, nx - 1)) * sx;
      const y = pad + (p.y / Math.max(1, ny - 1)) * sy;
      const isSel = i === selectedIdx;

      if (isSel) {
        // Subtle axis indicator ring
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(6, 182, 212, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(x, y, isSel ? 7.5 : 5.5, 0, Math.PI * 2);
      ctx.fillStyle = isSel ? '#fef08a' : display.pointColor;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();

      const label = String(Number(p.z.toFixed(2)));
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 3;
      ctx.strokeStyle = display.bgColor;
      ctx.strokeText(label, x + 9, y - 7);
      ctx.fillStyle = I.text;
      ctx.fillText(label, x + 9, y - 7);
    });

    ctx.restore();
  }, [nx, ny, surface, points, border, selectedIdx, nudgeAxis, display]);

  const eventToNode = (e: React.PointerEvent<HTMLCanvasElement> | React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0, cx: 0, cy: 0 };
    const r = canvas.getBoundingClientRect();
    const g = getGeom();
    const cx = ((e.clientX - r.left) / r.width) * g.logicalW;
    const cy = ((e.clientY - r.top) / r.height) * g.logicalH;
    const x = Math.round(clamp((cx - g.pad) / g.cw, 0, 1) * (nx - 1));
    const y = Math.round(clamp((cy - g.pad) / g.ch, 0, 1) * (ny - 1));
    return { x, y, cx, cy, g };
  };

  const hitTest = (cx: number, cy: number, g: ReturnType<typeof getGeom>) => {
    let best = -1;
    let bestD = 16;
    points.forEach((p, i) => {
      const px = g.pad + (p.x / Math.max(1, nx - 1)) * g.cw;
      const py = g.pad + (p.y / Math.max(1, ny - 1)) * g.ch;
      const d = Math.hypot(cx - px, cy - py);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    return best;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y, cx, cy, g } = eventToNode(e);
    if (!g) return;
    const hit = hitTest(cx, cy, g);
    canvas.setPointerCapture(e.pointerId);

    if (hit >= 0) {
      dragRef.current = { idx: hit, moved: false, undoSaved: false };
      onSelectPoint(hit, false);
    } else {
      const curZ = surface[y * nx + x] ?? 0;
      const roundedZ = Math.round(curZ * 100) / 100;
      dragRef.current = {
        idx: points.length,
        moved: false,
        undoSaved: true,
      };
      onAddPoint({ x, y, z: roundedZ });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y, cx, cy, g } = eventToNode(e);
    if (!g) return;
    const zVal = surface[y * nx + x] ?? 0;
    setHoverInfo({ x, y, z: zVal });

    if (dragRef.current.idx < 0) {
      setCursorStyle(hitTest(cx, cy, g) >= 0 ? 'grab' : 'crosshair');
      return;
    }

    const pt = points[dragRef.current.idx];
    if (!pt || (pt.x === x && pt.y === y)) return;
    if (!dragRef.current.undoSaved) {
      onMovePointStart();
      dragRef.current.undoSaved = true;
    }
    dragRef.current.moved = true;
    onMovePoint(dragRef.current.idx, x, y);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.idx >= 0 && !dragRef.current.moved && e.pointerType !== 'touch') {
      onSelectPoint(dragRef.current.idx, true);
    }
    dragRef.current = { idx: -1, moved: false, undoSaved: false };
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { cx, cy, g } = eventToNode(e);
    if (!g) return;
    const hit = hitTest(cx, cy, g);
    if (hit >= 0) {
      onDeletePoint(hit);
    }
  };

  return (
    <div className="flex flex-col pm-panel overflow-hidden">
      <div className="flex items-center justify-between px-3 py-2 border-b pm-subhead">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">
            Plano XY · Edición
          </span>
          {hoverInfo && (
            <span
              className="text-[11px] font-mono tabular-nums"
              style={{ color: 'var(--pm-accent)' }}
            >
              ({hoverInfo.x}, {hoverInfo.y}) → Z {hoverInfo.z.toFixed(2)}
            </span>
          )}
        </div>
        <span className="text-[11px] hidden sm:inline" style={{ color: 'var(--pm-muted)' }}>
          Clic: añadir · Arrastrar: mover · Der.: borrar
        </span>
      </div>
      <div
        className="p-2 flex items-center justify-center"
        style={{ background: display.bgColor }}
      >
        <canvas
          ref={canvasRef}
          data-testid="canvas-2d"
          style={{ cursor: cursorStyle }}
          className="max-w-full max-h-[540px] w-auto h-auto rounded touch-none select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragRef.current = { idx: -1, moved: false, undoSaved: false };
          }}
          onPointerLeave={() => setHoverInfo(null)}
          onContextMenu={handleContextMenu}
        />
      </div>
    </div>
  );
};
