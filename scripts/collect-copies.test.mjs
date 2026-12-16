import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { listCopies, saveCopies } from './collect-copies.mjs';

const name = (digit) => digit.repeat(64);
const copy = (digit, fill = 'A') => ({ name: name(digit), version: 1, ciphertext: fill.repeat(40), iv: fill.repeat(16) });

async function serving(pages, run) {
  const server = createServer((request, response) => {
    const page = pages[new URL(request.url, 'http://x').searchParams.get('after') ?? ''];
    response.writeHead(page ? 200 : 503).end(JSON.stringify(page));
  }).listen(0, '127.0.0.1');
  await new Promise((done) => server.once('listening', done));
  try { return await run(`http://127.0.0.1:${server.address().port}/`); } finally { server.close(); }
}

async function inFolder(run) {
  const folder = await mkdtemp(join(tmpdir(), 'copies-'));
  try { return await run(folder); } finally { await rm(folder, { recursive: true }); }
}

test('reads every page', () => serving({ '': { copies: [copy('1')], next: name('1') }, [name('1')]: { copies: [copy('2')], next: null } },
  async (url) => assert.deepEqual([...(await listCopies(url)).keys()], [name('1') + '.json', name('2') + '.json'])));

test('saves nothing from a broken list', async () => {
  const broken = [
    { copies: [{ ...copy('1'), name: '../README' }], next: null },
    { copies: [{ ...copy('1'), ciphertext: '<script>' }], next: null },
    { copies: [copy('1')], next: name('1') },
  ];
  for (const page of broken) await serving({ '': page }, (url) => assert.rejects(listCopies(url), /Nothing was saved/));
});

test('adds, and keeps what changed or left the list unless asked', () => inFolder(async (folder) => {
  const list = (...copies) => serving({ '': { copies, next: null } }, listCopies);
  const read = async (digit) => JSON.parse(await readFile(join(folder, name(digit) + '.json'), 'utf8')).iv[0];
  assert.equal((await saveCopies(await list(copy('1'), copy('2')), folder)).added, 2);

  const changes = await list(copy('1', 'B'), copy('3'));
  assert.deepEqual(await saveCopies(changes, folder), { added: 1, changed: [name('1') + '.json'], withdrawn: [name('2') + '.json'] });
  assert.equal(await read('1'), 'A');
  assert.equal((await readdir(folder)).length, 3);

  assert.equal((await saveCopies(await list(), folder)).withdrawn.length, 3);
  assert.equal((await readdir(folder)).length, 3);

  await saveCopies(changes, folder, true);
  assert.equal(await read('1'), 'B');
  assert.deepEqual((await readdir(folder)).sort(), [name('1') + '.json', name('3') + '.json']);
}));
