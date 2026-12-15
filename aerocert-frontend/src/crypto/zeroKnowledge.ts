import { deriveMasterKey, generateSalt } from './keyDerivation';
import { encryptPayload, decryptPayload, hashPayload, importAesKey } from './payloadCrypto';

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export interface SerializedZeroKnowledgePayload {
  payloadCiphertext: string;
  payloadIv: string;
  payloadHash: string;
  dataHashHex: string;
}

export async function encryptForAnchor(
  plaintext: string,
  masterKey: Uint8Array,
): Promise<SerializedZeroKnowledgePayload> {
  const { ciphertext, iv } = await encryptPayload(plaintext, masterKey);
  const hashHex = await hashPayload(plaintext);
  const hashBytes = new Uint8Array(hashHex.match(/.{2}/g)!.map((h) => parseInt(h, 16)));
  return {
    payloadCiphertext: bytesToBase64(ciphertext),
    payloadIv: bytesToBase64(iv),
    payloadHash: bytesToBase64(hashBytes),
    dataHashHex: '0x' + hashHex,
  };
}

export async function decryptAnchorPayload(
  ciphertextB64: string,
  ivB64: string,
  masterKey: Uint8Array,
): Promise<string> {
  const ciphertext = base64ToBytes(ciphertextB64);
  const iv = base64ToBytes(ivB64);
  return decryptPayload(ciphertext, iv, masterKey);
}

export async function decryptBinaryPayload(
  ciphertextB64: string,
  ivB64: string,
  masterKey: Uint8Array,
): Promise<Uint8Array> {
  const ciphertext = base64ToBytes(ciphertextB64);
  const iv = base64ToBytes(ivB64);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    masterKey as BufferSource,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plaintextBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    ciphertext as BufferSource,
  );
  return new Uint8Array(plaintextBuffer);
}

export async function encryptBinaryPayload(
  plaintextBytes: Uint8Array,
  masterKey: Uint8Array,
): Promise<{ ciphertext: string; iv: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cryptoKey = await importAesKey(masterKey, 'encrypt');
  const ciphertextBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    cryptoKey,
    plaintextBytes as BufferSource,
  );
  return {
    ciphertext: bytesToBase64(new Uint8Array(ciphertextBuffer)),
    iv: bytesToBase64(iv),
  };
}

export async function sha256Bytes(bytes: Uint8Array): Promise<Uint8Array> {
  const hashBuffer = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return new Uint8Array(hashBuffer);
}

export async function deriveMasterKeyFromPassword(
  password: string,
  saltB64: string,
): Promise<Uint8Array> {
  const salt = base64ToBytes(saltB64);
  if (salt.length !== 16) throw new Error('Invalid reading key salt.');
  return deriveMasterKey(password, salt);
}

export function generateSaltBase64(): string {
  return bytesToBase64(generateSalt());
}
