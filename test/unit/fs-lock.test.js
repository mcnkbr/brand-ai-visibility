import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeAtomic } from '../../src/lib/fs.js';
import { withLock } from '../../src/lib/lock.js';

async function tmp(fn) {
  const dir = await mkdtemp(join(tmpdir(), 'fs-'));
  try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); }
}

test('writeAtomic replaces the file and leaves no temp files', () => tmp(async (dir) => {
  const f = join(dir, 'a.json');
  await writeAtomic(f, 'one');
  await writeAtomic(f, 'two');
  assert.equal(await readFile(f, 'utf8'), 'two');
  assert.deepEqual(await readdir(dir), ['a.json']);
}));

test('writeAtomic cleans up and throws when the target is unwritable', () => tmp(async (dir) => {
  await assert.rejects(writeAtomic(join(dir, 'missing', 'a.json'), 'x'));
  assert.deepEqual(await readdir(dir), []);
}));

test('lock: runs the function and releases afterwards', () => tmp(async (dir) => {
  const lock = join(dir, 'lock');
  assert.equal(await withLock(lock, async () => 'done'), 'done');
  assert.deepEqual(await readdir(dir), []);
}));

test('lock: released even when the function throws', () => tmp(async (dir) => {
  const lock = join(dir, 'lock');
  await assert.rejects(withLock(lock, async () => { throw new Error('boom'); }), /boom/);
  assert.deepEqual(await readdir(dir), []);
}));

test('lock: a second run is refused while the first is alive', () => tmp(async (dir) => {
  const lock = join(dir, 'lock');
  await withLock(lock, async () => {
    await assert.rejects(withLock(lock, async () => 'never'), /another run is using this folder/);
  });
}));

test('lock: a stale lock from a dead process is taken over', () => tmp(async (dir) => {
  const lock = join(dir, 'lock');
  await writeFile(lock, '999999');
  assert.equal(await withLock(lock, async () => 'ok', { isAlive: () => false }), 'ok');
}));

test('lock: a live owner blocks even if the file looks old', () => tmp(async (dir) => {
  const lock = join(dir, 'lock');
  await writeFile(lock, '12345');
  await assert.rejects(withLock(lock, async () => 'never', { isAlive: () => true }), /pid 12345/);
}));
