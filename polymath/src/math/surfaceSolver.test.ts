import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSpatialSurface,
  eval4DSurface,
  evalTimelineSurface,
} from './surfaceSolver';
import type {
  Axis4DConfig,
  AxisConfig,
  KeyframeState,
  Section4D,
  SolverConfig,
} from '../types/polymath';

const baseSolver: SolverConfig = {
  method: 'rbf_multiquadric',
  smoothIterations: 0,
  peakCurvature: 3,
  idwPower: 2.5,
};

test('RBF multiquadric & TPS pass accurately through control points and curve peaks smoothly', () => {
  const nx = 33;
  const ny = 33;
  const frame: KeyframeState = {
    id: 'f1',
    t: 0,
    border: null,
    points: [
      { x: 16, y: 16, z: 100 },
      { x: 4, y: 4, z: 0 },
      { x: 28, y: 4, z: 0 },
      { x: 4, y: 28, z: 0 },
      { x: 28, y: 28, z: 0 },
    ],
  };

  for (const method of ['rbf_multiquadric', 'rbf_tps'] as const) {
    const z = computeSpatialSurface(frame, nx, ny, {
      ...baseSolver,
      method,
    });

    // Exact fidelity at control points
    assert.ok(Math.abs(z[16 * nx + 16] - 100) < 1e-3);
    assert.ok(Math.abs(z[4 * nx + 4] - 0) < 1e-3);

    // Peak curvature check: 1 cell away from apex should form a rounded dome,
    // NOT a sharp spike dropping drastically.
    const apex = z[16 * nx + 16];
    const neighbor1 = z[16 * nx + 15];
    const neighbor2 = z[16 * nx + 14];
    assert.ok(neighbor1 > 85 && neighbor1 < apex, `Expected curved shoulder >85, got ${neighbor1}`);
    assert.ok(neighbor2 < neighbor1, 'Expected monotonic smooth descent near apex');
  }
});

test('Cyclic vs non-cyclic timeline interpolation behaves accurately', () => {
  const nx = 9;
  const ny = 9;
  const f0: KeyframeState = {
    id: 'a',
    t: 0,
    border: null,
    points: [{ x: 4, y: 4, z: 10 }],
  };
  const f10: KeyframeState = {
    id: 'b',
    t: 10,
    border: null,
    points: [{ x: 4, y: 4, z: 50 }],
  };

  const openAxis: AxisConfig = {
    label: 'Paso',
    unit: '',
    min: 0,
    max: 12,
    step: 1,
    cyclic: false,
  };

  // In non-cyclic mode, t=11 is past the last keyframe (t=10), so it clamps at 50 instead of wrapping toward 10
  const openPast = evalTimelineSurface([f0, f10], 11, openAxis, nx, ny, baseSolver);
  assert.ok(Math.abs(openPast[4 * nx + 4] - 50) < 1e-6);

  const cyclicAxis: AxisConfig = { ...openAxis, cyclic: true };
  // In cyclic mode with period = 13 (0..12 step 1), t=11.5 is halfway between t=10 (50) and t=13(=0, z=10)
  const cyclicWrap = evalTimelineSurface([f0, f10], 11.5, cyclicAxis, nx, ny, baseSolver);
  const val = cyclicWrap[4 * nx + 4];
  assert.ok(val > 15 && val < 45, `Expected cyclic wrap toward 10, got ${val}`);
});

test('4D section interpolation morphs smoothly across W axis', () => {
  const nx = 9;
  const ny = 9;
  const axis: AxisConfig = {
    label: 'Hora',
    unit: ':00',
    min: 0,
    max: 23,
    step: 1,
    cyclic: true,
  };
  const axis4D: Axis4DConfig = {
    label: 'Sección 4D',
    unit: '',
    interpolate4D: true,
    cyclic4D: false,
  };
  const sections: Section4D[] = [
    {
      id: 'w0',
      w: 0,
      name: 'S0',
      frames: [{ id: 'f0', t: 0, border: null, points: [{ x: 4, y: 4, z: 0 }] }],
    },
    {
      id: 'w1',
      w: 1,
      name: 'S1',
      frames: [{ id: 'f1', t: 0, border: null, points: [{ x: 4, y: 4, z: 100 }] }],
    },
  ];

  const mid = eval4DSurface(sections, 'w0', 0.5, 0, axis, axis4D, nx, ny, baseSolver);
  assert.ok(Math.abs(mid[4 * nx + 4] - 50) < 1e-6);
});
