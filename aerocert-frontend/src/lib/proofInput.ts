import { base64ToBytes } from '../crypto/zeroKnowledge';

const VERIFY_PAYLOAD_MAX_BASE64_CHARS = 256 * 1024;
export const VERIFY_PAYLOAD_MAX_DECODED_BYTES = 192 * 1024;
export type FragmentPayloadDecodeResult =
  | { status: 'ok'; plaintext: string }
  | { status: 'missing' }
  | { status: 'malformed' }
  | { status: 'too-large' };

export function decodeFragmentPayload(hash: string): FragmentPayloadDecodeResult {
  // Only accept the named proof fragment.
  if (!hash) return { status: 'missing' };
  const stripped = hash.startsWith('#') ? hash.slice(1) : hash;
  const match = stripped.match(/^p=(.*)$/);
  if (!match) return { status: 'missing' };
  if (!match[1]) return { status: 'malformed' };
  if (match[1].length > VERIFY_PAYLOAD_MAX_BASE64_CHARS) return { status: 'too-large' };
  try {
    const bytes = base64ToBytes(match[1]);
    if (bytes.byteLength > VERIFY_PAYLOAD_MAX_DECODED_BYTES) return { status: 'too-large' };
    return { status: 'ok', plaintext: new TextDecoder().decode(bytes) };
  } catch {
    return { status: 'malformed' };
  }
}

export function getExpiredDate(expiryDate?: string | null, claimsProofGroup = false): string | null {
  if (claimsProofGroup || !expiryDate) return null;
  const parsedDate = new Date(expiryDate);
  if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== expiryDate) {
    return null;
  }

  const today = new Date();
  const localDate = [
    String(today.getFullYear()).padStart(4, '0'),
    String(today.getMonth() + 1).padStart(2, '0'),
    String(today.getDate()).padStart(2, '0'),
  ].join('-');
  return expiryDate < localDate ? expiryDate : null;
}
