import test from 'node:test';
import assert from 'node:assert/strict';
import { packPngsToIco } from './iconGenerator';

test('packPngsToIco builds valid ICO header, directory entries, and PNG payloads', () => {
  const dummy32 = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
  const dummy256 = new Uint8Array([137, 80, 78, 71, 5, 6, 7, 8, 9, 10]);

  const ico = packPngsToIco([
    { size: 32, pngBytes: dummy32 },
    { size: 256, pngBytes: dummy256 },
  ]);

  const view = new DataView(ico.buffer);
  assert.equal(view.getUint16(0, true), 0); // reserved
  assert.equal(view.getUint16(2, true), 1); // ICO type
  assert.equal(view.getUint16(4, true), 2); // 2 images

  // Entry 0 (32px)
  assert.equal(ico[6], 32);
  assert.equal(ico[7], 32);
  assert.equal(view.getUint32(14, true), dummy32.length);
  assert.equal(view.getUint32(18, true), 6 + 32);

  // Entry 1 (256px encoded as 0)
  assert.equal(ico[22], 0);
  assert.equal(ico[23], 0);
  assert.equal(view.getUint32(30, true), dummy256.length);
  assert.equal(view.getUint32(34, true), 6 + 32 + dummy32.length);

  // Total size check
  assert.equal(ico.length, 6 + 32 + dummy32.length + dummy256.length);
});
