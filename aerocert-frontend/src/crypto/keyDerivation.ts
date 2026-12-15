import { argon2id } from 'hash-wasm';
import { PasswordSecuringError, SecuringTooLongError } from './passwordSecuring';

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
  const request = {
    password,
    salt,
    parallelism: params.parallelism,
    iterations: params.iterations,
    memorySize: params.memorySize,
    hashLength: params.hashLength,
  };
  return inWorker(request).catch((error: unknown) => {
    if (!(error instanceof WorkerUnavailable)) throw error;
    // A browser that cannot start this kind of worker does it on the page, slower but done.
    return argon2id({ ...request, outputType: 'binary' }).catch(() => { throw new PasswordSecuringError(); });
  });
}

// Past this, a phone that suspended the tab or a worker that never answers is
// stopped and the person is offered to try again, instead of an endless wait.
export const DERIVATION_TIMEOUT_MS = 30_000;

class WorkerUnavailable extends Error {}

// Argon2id holds the thread it runs on for seconds on a modest phone: off the
// page, so that the page can say it is working instead of freezing.
function inWorker(request: Omit<Parameters<typeof argon2id>[0], 'outputType'>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') {
      reject(new WorkerUnavailable());
      return;
    }
    let worker: Worker;
    try {
      worker = new Worker(new URL('./argon2.worker.ts', import.meta.url), { type: 'module' });
    } catch {
      reject(new WorkerUnavailable());
      return;
    }
    let answered = false;
    const timer = setTimeout(() => {
      worker.terminate();
      reject(new SecuringTooLongError());
    }, DERIVATION_TIMEOUT_MS);
    const done = () => {
      clearTimeout(timer);
      worker.terminate();
    };
    worker.onmessage = ({ data }: MessageEvent<{ ready?: true; key?: Uint8Array | null }>) => {
      if (data.ready) {
        answered = true;
        return;
      }
      done();
      if (data.key instanceof Uint8Array) resolve(data.key);
      else reject(new PasswordSecuringError());
    };
    worker.onerror = (event) => {
      event.preventDefault();
      done();
      // A worker that fails before it starts was never able to load: the page does the work.
      reject(answered ? new PasswordSecuringError() : new WorkerUnavailable());
    };
    worker.postMessage(request);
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
