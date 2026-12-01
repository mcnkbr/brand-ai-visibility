import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildConfig } from '../../src/core/config.js';
import { createStore, keyOf } from '../../src/core/store.js';
import { parseOptions } from '../../src/cli/options.js';

const opt = (...a) => parseOptions(['--brand', 'x', ...a]);

test('key format with search off matches the original, so old caches stay valid', () => {
  const expected = createHash('sha1').update(['openai', 'gpt-4o-mini', 350, 'Q', 0].join('|')).digest('hex');
  assert.equal(keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({}) }), expected);
});

test('search changes the key, and so does maxSearches', () => {
  const cfg = buildConfig({});
  const off = keyOf('openai', 'Q', 0, { opts: opt(), cfg });
  const on2 = keyOf('openai', 'Q', 0, { opts: opt('--search', 'openai'), cfg });
  const on3 = keyOf('openai', 'Q', 0, { opts: opt('--search', 'openai', '--maxSearches', '3'), cfg });
  assert.notEqual(off, on2);
  assert.notEqual(on2, on3);
});

test('changing the model through env changes the key', () => {
  assert.notEqual(
    keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({}) }),
    keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({ OPENAI_MODEL: 'other' }) }),
  );
});

test('store: read/write, missing key gives null, batch state persists', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'store-'));
  try {
    const s = createStore(dir);
    await s.init();
    assert.equal(await s.read('missing'), null);
    await s.write('k', { text: 'a' });
    assert.deepEqual(await s.read('k'), { text: 'a' });
    assert.deepEqual(await s.loadState(), []);
    await s.saveState([{ id: 1 }]);
    assert.deepEqual(await s.loadState(), [{ id: 1 }]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
