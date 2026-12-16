// Saves the sealed copies that AeroCert lists, one file per proof, in copies/.
// Copies are only ever added. A copy that changed or left the list is reported
// and kept as it is: whoever holds the AeroCert address one day can neither
// erase nor replace what was saved. Run with --apply to accept the reported
// changes after checking them.
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SOURCE = 'https://api.aerocert.co/api/v1/public/sealed-copies';
const NAME = /^[0-9a-f]{64}$/;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const MAX_COPIES = 100_000;
const MAX_LENGTH = 400_000;

function readCopy({ name, version, ciphertext, iv }) {
  const valid = NAME.test(name) && version === 1 && typeof ciphertext === 'string' && ciphertext.length <= MAX_LENGTH
    && BASE64.test(ciphertext) && typeof iv === 'string' && iv.length === 16 && BASE64.test(iv);
  if (!valid) throw new Error('The list has an entry that is not a sealed copy. Nothing was saved.');
  return [name + '.json', JSON.stringify({ version, ciphertext, iv }) + '\n'];
}

export async function listCopies(source = SOURCE) {
  const copies = new Map();
  for (let after = ''; after !== null;) {
    const response = await fetch(after ? `${source}?after=${after}` : source, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`The list answered ${response.status}. Nothing was saved.`);
    const page = await response.json();
    for (const entry of page.copies) copies.set(...readCopy(entry));
    if (copies.size > MAX_COPIES) throw new Error('The list is longer than expected. Nothing was saved.');
    if (page.next !== null && !(NAME.test(page.next) && page.next > after)) throw new Error('The list does not move on. Nothing was saved.');
    after = page.next;
  }
  return copies;
}

export async function saveCopies(copies, directory, apply = false) {
  await mkdir(directory, { recursive: true });
  const saved = new Set((await readdir(directory)).filter((file) => NAME.test(file.replace(/\.json$/, ''))));
  const report = { added: 0, changed: [], withdrawn: [...saved].filter((file) => !copies.has(file)) };
  for (const [file, content] of copies) {
    const path = join(directory, file);
    if (!saved.has(file)) report.added++;
    else if (await readFile(path, 'utf8') === content) continue;
    else {
      report.changed.push(file);
      if (!apply) continue;
    }
    await writeFile(path, content);
  }
  if (apply) for (const file of report.withdrawn) await rm(join(directory, file));
  return report;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const apply = process.argv.includes('--apply');
  const { added, changed, withdrawn } = await saveCopies(await listCopies(), resolve('copies'), apply);
  console.log(`${added} copies added.`);
  if (changed.length) console.log(`${changed.length} changed on the site, ${apply ? 'replaced here' : 'kept as saved'}: ${changed.join(', ')}`);
  if (withdrawn.length) console.log(`${withdrawn.length} no longer listed, ${apply ? 'removed here' : 'kept as saved'}: ${withdrawn.join(', ')}`);
}
