import { base64ToBytes } from '../crypto/zeroKnowledge';
import { decryptPayload } from '../crypto/payloadCrypto';

/**
 * Sealed copies kept outside AeroCert, one file per proof, named by the
 * SHA-256 of the code in the link. The key stays in the link, so whoever hosts
 * a copy can neither read it nor replace it with another content.
 */
export const COPY_SOURCES = [
  'https://raw.githubusercontent.com/kepler-aviation/aerocert-proof-reader/main/copies/',
  'https://cdn.jsdelivr.net/gh/kepler-aviation/aerocert-proof-reader@main/copies/',
];

const COPY_LIMIT = 400_000;

export class MissingCopy extends Error {}
export class UnreachableCopies extends Error {}
export class WrongKey extends Error {}

/** The code and key of a printed QR link, whichever site it names. */
export function parseShortLink(text: string) {
  const link = text.length < 2_000 && URL.canParse(text.trim()) ? new URL(text.trim()) : null;
  const code = link && /\/q\/([A-Za-z0-9_-]{8,128})\/?$/.exec(link.pathname);
  const key = link && /^#k=([A-Za-z0-9_-]{43})$/.exec(link.hash);
  if (!link || !code || !key || !['https:', 'http:'].includes(link.protocol)) return null;
  return { code: code[1], key: base64ToBytes(key[1].replace(/-/g, '+').replace(/_/g, '/') + '=') };
}

export async function copyName(code: string) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)));
  return [...digest].map(byte => byte.toString(16).padStart(2, '0')).join('') + '.json';
}

/** Null when the source answers that it has no such copy. Anything else unexpected throws. */
async function fetchCopy(url: string) {
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: AbortSignal.timeout(15_000),
  });
  if (response.status === 404) return null;
  if (!response.ok || Number(response.headers.get('content-length')) > COPY_LIMIT) throw Error();
  const text = await response.text();
  if (text.length > COPY_LIMIT) throw Error();
  const copy = JSON.parse(text);
  if (copy?.version !== 1 || typeof copy.ciphertext !== 'string' || typeof copy.iv !== 'string') throw Error();
  return { ciphertext: base64ToBytes(copy.ciphertext), iv: base64ToBytes(copy.iv) };
}

export async function readShortLink(link: NonNullable<ReturnType<typeof parseShortLink>>, sources = COPY_SOURCES) {
  const name = await copyName(link.code);
  let failure: Error = new MissingCopy();
  for (const source of sources) {
    const copy = await fetchCopy(source + name).catch(() => undefined);
    if (copy === undefined) {
      if (failure instanceof MissingCopy) failure = new UnreachableCopies();
      continue;
    }
    if (!copy) continue;
    try { return await decryptPayload(copy.ciphertext, copy.iv, link.key); }
    catch { failure = new WrongKey(); }
  }
  throw failure;
}
