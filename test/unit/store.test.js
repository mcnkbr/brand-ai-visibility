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

test('arama kapalıyken cache anahtarı eski formatla aynı (geriye uyum)', () => {
  const expected = createHash('sha1').update(['openai', 'gpt-4o-mini', 350, 'Q', 0].join('|')).digest('hex');
  assert.equal(keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({}) }), expected);
});

test('arama açıkken anahtar farklı; maxSearches de anahtarı değiştirir', () => {
  const cfg = buildConfig({});
  const off = keyOf('openai', 'Q', 0, { opts: opt(), cfg });
  const on2 = keyOf('openai', 'Q', 0, { opts: opt('--search', 'openai'), cfg });
  const on3 = keyOf('openai', 'Q', 0, { opts: opt('--search', 'openai', '--maxSearches', '3'), cfg });
  assert.notEqual(off, on2);
  assert.notEqual(on2, on3);
});

test('model env ile değişince anahtar değişir', () => {
  assert.notEqual(keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({}) }),
    keyOf('openai', 'Q', 0, { opts: opt(), cfg: buildConfig({ OPENAI_MODEL: 'baska' }) }));
});

test('depo: yaz/oku, olmayan anahtar null, batch durumu kalıcı', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'store-'));
  try {
    const s = createStore(dir);
    await s.init();
    assert.equal(await s.read('yok'), null);
    await s.write('k', { text: 'a' });
    assert.deepEqual(await s.read('k'), { text: 'a' });
    assert.deepEqual(await s.loadState(), []);
    await s.saveState([{ id: 1 }]);
    assert.deepEqual(await s.loadState(), [{ id: 1 }]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
