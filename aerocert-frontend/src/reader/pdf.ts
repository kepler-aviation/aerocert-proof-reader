import { readScan } from './photo';
import { readLink } from './proof';
import { getDocument, PDFWorker } from 'pdfjs-dist';
import { VERIFY_PAYLOAD_MAX_DECODED_BYTES } from '../lib/proofInput';

/** The PDF carries no proof data. A scan may still show the QR code, whose link is given here. */
export class MissingProofData extends Error {
  constructor(readonly scannedLink: string | null = null) { super('No usable full link or attachment'); }
}

const SCANNED_PAGES = 6;

declare const PDF_WORKER_SOURCE: string;

interface Word {
  text: string;
  page: number;
  x: number;
  y: number;
  size: number;
}

export async function extractPdf(file: File): Promise<string> {
  if (file.size > 12 * 1024 * 1024 || await file.slice(0, 5).text() !== '%PDF-') throw Error();
  const url = URL.createObjectURL(new Blob([PDF_WORKER_SOURCE], { type: 'text/javascript' }));
  const port = new Worker(url);
  const worker = PDFWorker.create({ port });
  const timeout = AbortSignal.timeout(15_000);
  try {
    return await Promise.race([
      readSheet(await file.arrayBuffer(), worker),
      new Promise<never>((_, reject) => {
        timeout.onabort = () => reject(Error());
        port.onerror = () => reject(Error());
      }),
    ]);
  } finally {
    timeout.onabort = null;
    worker.destroy();
    port.terminate();
    URL.revokeObjectURL(url);
  }
}

export async function readSheet(data: ArrayBuffer, worker?: PDFWorker): Promise<string> {
  const task = getDocument({
    data, worker, isEvalSupported: false, useWorkerFetch: false, disableFontFace: true,
    useSystemFonts: false, useWasm: false, stopAtErrors: true, verbosity: 0,
  });
  try {
    const doc = await task.promise;
    const files = await doc.getAttachments();
    const bytes = files?.['aerocert-sealed-content.json']?.content;
    if (bytes !== undefined) {
      if (!ArrayBuffer.isView(bytes) || bytes.byteLength > VERIFY_PAYLOAD_MAX_DECODED_BYTES) throw Error();
      return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
    }
    // Older PDFs carry the entire proof in the printed link. Never visit it.
    if (doc.numPages > 128) throw Error();
    const words: Word[] = [];
    let length = 0;
    for (let page = 1; page <= doc.numPages; page++) {
      const current = await doc.getPage(page);
      const stream = current.streamTextContent().getReader();
      while (true) {
        const chunk = await stream.read();
        if (chunk.done) break;
        for (const item of chunk.value.items) {
          if (!('str' in item)) continue;
          length += item.str.length;
          if (length > 1_000_000 || words.length > 40_000) throw Error();
          const text = item.str.trim();
          if (!text) continue;
          const mm = (points: number) => Math.round(points * 25.4 / 72);
          words.push({ text, page, x: mm(item.transform[4]), y: mm(current.view[3] - item.transform[5]), size: Math.round(item.height * 10) / 10 });
        }
      }
      current.cleanup();
    }
    const annex = words.findIndex(word => word.text === 'Sealed content, printed in full');
    let link = annex >= 0
      ? words.slice(annex + 1).filter(w => w.size === 7.4 && w.y > 30 && w.y < 282).map(w => w.text).join('')
      : inlineLink(words);
    if (!link.includes('#p=')) link = unlabelledLink(words);
    try { return readLink(link); }
    catch {
      for (let page = 1; page <= Math.min(doc.numPages, SCANNED_PAGES); page++) {
        const found = await readScan(await doc.getPage(page)).catch(() => null);
        if (found) throw new MissingProofData(found);
      }
      throw new MissingProofData();
    }
  } finally { await task.destroy(); }
}

function unlabelledLink(words: Word[]) {
  const first = words.findIndex(w => /^https?:\/\/[^\s]+\/verify\/?#p=/.test(w.text));
  if (first < 0) return '';
  const parts = [words[first].text];
  for (const w of words.slice(first + 1)) {
    if (w.size !== words[first].size || w.x !== words[first].x || !/^[A-Za-z0-9+/%=]+$/.test(w.text)) break;
    parts.push(w.text);
  }
  return parts.join('');
}

function inlineLink(words: Word[]) {
  // When the public URL is itself the full link, the sheet prints it once.
  const full = words.findIndex(w => /^Self-contained link( \(works without AeroCert\))?$/i.test(w.text));
  const at = full >= 0 ? full : words.findIndex(w => w.text.toLowerCase() === 'public verifier');
  if (at < 0) return '';
  const chunks = [];
  for (const word of words.slice(at + 1)) {
    if (word.y >= 282 || word.page !== words[at].page) break;
    if (words[at].x === 18 ? word.size !== 7 || word.x > 140 : word.x < 100) break;
    chunks.push(word.text);
  }
  return chunks.join('');
}
