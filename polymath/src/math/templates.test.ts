import test from 'node:test';
import assert from 'node:assert/strict';
import { generateTemplateKeyPoints, TEMPLATE_CATALOG } from './templates';
import type { TemplateParams } from '../types/polymath';

test('All templates produce sparse key points only and stay within grid bounds', () => {
  const nx = 64;
  const ny = 48;
  for (const meta of TEMPLATE_CATALOG) {
    const params: TemplateParams = {
      id: meta.id,
      amplitude: 60,
      base: 10,
      centerX: 0.5,
      centerY: 0.5,
      spread: 0.8,
      angleDeg: 30,
      applyScope: 'replace',
    };
    const pts = generateTemplateKeyPoints(params, nx, ny);
    assert.ok(pts.length >= 4 && pts.length <= 16, `${meta.id} produced ${pts.length} points (expected sparse 4..16)`);
    for (const p of pts) {
      assert.ok(p.x >= 0 && p.x < nx, `${meta.id} x out of bounds: ${p.x}`);
      assert.ok(p.y >= 0 && p.y < ny, `${meta.id} y out of bounds: ${p.y}`);
      assert.ok(Number.isFinite(p.z), `${meta.id} z is not finite`);
    }
  }
});

test('Template amplitude & base parameters scale key points cleanly', () => {
  const baseParams: TemplateParams = {
    id: 'gaussian',
    amplitude: 50,
    base: 20,
    centerX: 0.5,
    centerY: 0.5,
    spread: 1,
    angleDeg: 0,
    applyScope: 'replace',
  };
  const pts = generateTemplateKeyPoints(baseParams, 41, 41);
  const centerPt = pts.find((p) => p.x === 20 && p.y === 20);
  assert.ok(centerPt, 'Center apex point should exist');
  assert.equal(centerPt.z, 70);
});
