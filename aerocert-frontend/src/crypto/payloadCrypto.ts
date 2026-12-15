const KEY_BYTES = 32;
const IV_BYTES = 12;
const ALGO_NAME = 'AES-GCM';

export interface EncryptedPayload {
  ciphertext: Uint8Array;
  iv: Uint8Array;
}

/** A key wiped when the proof details locked: sealing with it would publish what it protects. */
export class WipedKeyError extends Error {
  constructor() {
    super('Your proof details were locked before this finished. Try again.');
    this.name = 'WipedKeyError';
  }
}

export async function importAesKey(
  key: Uint8Array,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  if (!(key instanceof Uint8Array) || key.length !== KEY_BYTES) {
    throw new Error(`key must be a Uint8Array of exactly ${KEY_BYTES} bytes (AES-256)`);
  }
  if (usage === 'encrypt' && key.every((byte) => byte === 0)) throw new WipedKeyError();
  return crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: ALGO_NAME, length: 256 },
    false,
    [usage],
  );
}

export async function encryptPayload(
  plaintext: string,
  key: Uint8Array,
): Promise<EncryptedPayload> {
  if (typeof plaintext !== 'string') {
    throw new Error('plaintext must be a string');
  }
  const cryptoKey = await importAesKey(key, 'encrypt');
  const iv = new Uint8Array(IV_BYTES);
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: ALGO_NAME, iv },
    cryptoKey,
    encoded,
  );
  return { ciphertext: new Uint8Array(ciphertextBuffer), iv };
}

export async function decryptPayload(
  ciphertext: Uint8Array,
  iv: Uint8Array,
  key: Uint8Array,
): Promise<string> {
  if (!(ciphertext instanceof Uint8Array) || ciphertext.length === 0) {
    throw new Error('ciphertext must be a non-empty Uint8Array');
  }
  if (!(iv instanceof Uint8Array) || iv.length !== IV_BYTES) {
    throw new Error(`iv must be a Uint8Array of exactly ${IV_BYTES} bytes`);
  }
  const cryptoKey = await importAesKey(key, 'decrypt');
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: ALGO_NAME, iv },
    cryptoKey,
    ciphertext as BufferSource,
  );
  return new TextDecoder().decode(plaintextBuffer);
}

export async function hashPayload(plaintext: string): Promise<string> {
  if (typeof plaintext !== 'string') {
    throw new Error('plaintext must be a string');
  }
  const encoded = new TextEncoder().encode(plaintext);
  const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(hashBuffer), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
}
