import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';

const file = 'proof-reader.html';
const expected = (await readFile('SHA256SUMS', 'utf8')).trim();
const actual = createHash('sha256').update(await readFile(file)).digest('hex');
if (expected !== actual + '  ' + file) {
  console.error('Checksum mismatch. Do not use this copy. Computed SHA-256:', actual);
  process.exitCode = 1;
} else {
  console.log(file, 'OK', actual);
}
