export interface IconEntryInput {
  size: number;
  pngBytes: Uint8Array;
}

/**
 * Packs one or more square PNG buffers into a valid Windows .ico binary.
 * Windows Vista/7/10/11 natively supports PNG-compressed payloads inside .ico.
 */
export function packPngsToIco(entries: IconEntryInput[]): Uint8Array {
  const count = entries.length;
  const headerSize = 6 + count * 16;
  let totalSize = headerSize;
  for (const e of entries) totalSize += e.pngBytes.length;

  const buf = new Uint8Array(totalSize);
  const view = new DataView(buf.buffer);

  // ICONDIR header: reserved=0 (2B), type=1 for ICO (2B), count (2B)
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, count, true);

  let offset = headerSize;
  for (let i = 0; i < count; i++) {
    const { size, pngBytes } = entries[i];
    const dirPos = 6 + i * 16;
    // Width/height: 0 means 256px in ICO format
    buf[dirPos] = size >= 256 ? 0 : size;
    buf[dirPos + 1] = size >= 256 ? 0 : size;
    buf[dirPos + 2] = 0; // palette count
    buf[dirPos + 3] = 0; // reserved
    view.setUint16(dirPos + 4, 1, true); // color planes
    view.setUint16(dirPos + 6, 32, true); // bits per pixel
    view.setUint32(dirPos + 8, pngBytes.length, true); // size in bytes
    view.setUint32(dirPos + 12, offset, true); // offset in file

    buf.set(pngBytes, offset);
    offset += pngBytes.length;
  }

  return buf;
}

function loadLogoImage(logoSrc: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const isExternalHttp =
      /^https?:\/\//i.test(logoSrc) &&
      (typeof window === 'undefined' || !logoSrc.startsWith(window.location.origin));
    if (isExternalHttp) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('No se pudo cargar la imagen del logo.'));
    img.src = logoSrc;
  });
}

async function renderImageElementToPngBytes(
  img: HTMLImageElement,
  size: number,
  radiusRatio = 0.18,
  bgColor = '#090e17'
): Promise<Uint8Array> {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D no disponible');

  const r = size * Math.max(0, Math.min(0.5, radiusRatio));
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.quadraticCurveTo(size, 0, size, r);
  ctx.lineTo(size, size - r);
  ctx.quadraticCurveTo(size, size, size - r, size);
  ctx.lineTo(r, size);
  ctx.quadraticCurveTo(0, size, 0, size - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.clip();

  if (bgColor !== 'transparent') {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);
  }

  const natW = img.naturalWidth || img.width || size;
  const natH = img.naturalHeight || img.height || size;
  const scale = Math.min((size * 0.86) / natW, (size * 0.86) / natH);
  const w = natW * scale;
  const h = natH * scale;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (blob) {
    const ab = await blob.arrayBuffer();
    return new Uint8Array(ab);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const b64 = dataUrl.split(',')[1] ?? '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function renderLogoToPngBytes(
  logoSrc: string,
  size: number,
  radiusRatio = 0.18,
  bgColor = '#090e17'
): Promise<Uint8Array> {
  const img = await loadLogoImage(logoSrc);
  return renderImageElementToPngBytes(img, size, radiusRatio, bgColor);
}

export async function generateLogoIcoBlob(
  logoSrc: string,
  radiusRatio = 0.18,
  bgColor = '#090e17'
): Promise<Blob> {
  const img = await loadLogoImage(logoSrc);
  const sizes = [32, 64, 256];
  const entries: IconEntryInput[] = await Promise.all(
    sizes.map(async (size) => ({
      size,
      pngBytes: await renderImageElementToPngBytes(img, size, radiusRatio, bgColor),
    }))
  );
  const icoBytes = packPngsToIco(entries);
  return new Blob([icoBytes as unknown as BlobPart], { type: 'image/x-icon' });
}
