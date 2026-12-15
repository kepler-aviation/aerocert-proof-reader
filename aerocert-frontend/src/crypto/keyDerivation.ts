import { argon2id } from 'hash-wasm';

export const ARGON2_PARAMS = {
  parallelism: 4,
  iterations: 3,
  memorySize: 64 * 1024,
  hashLength: 32,
  outputType: 'binary',
} as const;

const MIN_SALT_BYTES = 16;
const SALT_BYTES = 16;

export interface Argon2idParams {
  parallelism: number;
  iterations: number;
  memorySize: number;
  hashLength: number;
}

export async function deriveArgon2idKey(
  password: string,
  salt: Uint8Array,
  params: Argon2idParams,
): Promise<Uint8Array> {
  if (typeof password !== 'string' || password.length === 0) {
    throw new Error('password must be a non-empty string');
  }
  if (!(salt instanceof Uint8Array) || salt.length < MIN_SALT_BYTES) {
    throw new Error(`salt must be a Uint8Array of at least ${MIN_SALT_BYTES} bytes`);
  }
  return argon2id({
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: params.hashLength,
    outputType: 'binary',
  });
}

export function deriveMasterKey(
  password: string,
  salt: Uint8Array,
): Promise<Uint8Array> {
  return deriveArgon2idKey(password, salt, ARGON2_PARAMS);
}

export function generateSalt(): Uint8Array {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  return salt;
}
