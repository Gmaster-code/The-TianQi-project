import test from 'node:test';
import assert from 'node:assert/strict';
import { generateExport } from './exporter';
import type { Axis4DConfig, AxisConfig, Section4D, SolverConfig } from '../types/polymath';

const solver: SolverConfig = {
  method: 'rbf_multiquadric',
  smoothIterations: 0,
  peakCurvature: 3,
  idwPower: 2.5,
};
const axis: AxisConfig = {
  label: 'Paso',
  unit: '',
  min: 0,
  max: 2,
  step: 1,
  cyclic: false,
};
const axis4D: Axis4DConfig = {
  label: 'W',
  unit: '',
  interpolate4D: false,
  cyclic4D: false,
};
const sections: Section4D[] = [
  {
    id: 's0',
    w: 0,
    name: 'W0',
    frames: [
      { id: 'f0', t: 0, border: null, points: [{ x: 1, y: 1, z: 200.5 }] },
      { id: 'f1', t: 2, border: null, points: [{ x: 1, y: 1, z: -5.25 }] },
    ],
  },
  {
    id: 's1',
    w: 1,
    name: 'W1',
    frames: [{ id: 'f2', t: 0, border: null, points: [{ x: 1, y: 1, z: 12 }] }],
  },
];

test('Pure brackets-only export contains only brackets and numbers', () => {
  const res = generateExport(sections, 's0', 0, 0, axis, axis4D, 3, 3, solver, {
    dataType: 'float',
    format: 'brackets_only',
    scope: 'current_2d',
    decimals: 2,
    variableName: 'M',
    timelineSamples: 3,
  });
  assert.ok(res.text.startsWith('['));
  assert.ok(res.text.endsWith(']'));
  assert.ok(!res.text.includes('#pragma'));
  assert.ok(!res.text.includes('const'));
  const parsed = JSON.parse(res.text);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[1][1], 200.5);
});

test('Pure braces-only export works cleanly and detects int8_t overflow', () => {
  const res = generateExport(sections, 's0', 0, 0, axis, axis4D, 3, 3, solver, {
    dataType: 'int8_t',
    format: 'braces_only',
    scope: 'current_2d',
    decimals: 0,
    variableName: 'M',
    timelineSamples: 3,
  });
  assert.ok(res.text.startsWith('{'));
  assert.ok(res.text.endsWith('}'));
  assert.ok(res.clippedCount > 0, '200.5 should trigger int8_t clipping count');
  assert.ok(res.text.includes('127'));
});

test('4D tensor export outputs [NW][NT][NY][NX] across all sections', () => {
  const res = generateExport(sections, 's0', 0, 0, axis, axis4D, 3, 3, solver, {
    dataType: 'double',
    format: 'json',
    scope: 'tensor_4d',
    decimals: 2,
    variableName: 'TENSOR',
    timelineSamples: 3,
  });
  const parsed = JSON.parse(res.text);
  assert.equal(parsed.length, 2); // 2 4D sections
  assert.equal(parsed[0].length, 3); // 3 timeline steps
  assert.equal(parsed[0][0].length, 3); // NY = 3
  assert.equal(parsed[0][0][0].length, 3); // NX = 3
});
