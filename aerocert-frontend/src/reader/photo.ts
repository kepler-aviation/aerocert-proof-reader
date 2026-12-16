import jsQR from 'jsqr';
import type { PDFPageProxy } from 'pdfjs-dist';

export class NoCode extends Error {}

const codeIn = ({ data, width, height }: ImageData) => jsQR(data, width, height)?.data || null;

/** The link in the QR code of a photo. The photo is read on this device. */
export async function readPhoto(file: File): Promise<string> {
  if (file.size > 40 * 1024 * 1024) throw Error();
  const photo = await createImageBitmap(file);
  try {
    // A dense code needs detail, a noisy photo reads better once reduced.
    for (const side of [1600, 1000, 2600, 600]) {
      const scale = Math.min(1, side / Math.max(photo.width, photo.height));
      const { canvas, context } = sheet(photo.width * scale, photo.height * scale);
      context.drawImage(photo, 0, 0, canvas.width, canvas.height);
      const found = codeIn(context.getImageData(0, 0, canvas.width, canvas.height));
      if (found) return found;
    }
  } finally { photo.close(); }
  throw new NoCode();
}

/** The link in the QR code of a scanned page, or null. */
export async function readScan(page: PDFPageProxy): Promise<string | null> {
  const { width, height } = page.getViewport({ scale: 1 });
  for (const side of [1800, 1100, 2600]) {
    const viewport = page.getViewport({ scale: side / Math.max(width, height) });
    const { canvas, context } = sheet(viewport.width, viewport.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const found = codeIn(context.getImageData(0, 0, canvas.width, canvas.height));
    if (found) return found;
  }
  return null;
}

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}
