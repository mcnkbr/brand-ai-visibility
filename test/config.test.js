import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { buildConfig, parseOptions, DEFAULT_QUESTION } from '../src/config.js';
import { keyOf } from '../src/cache.js';
import { parseDotEnv, loadDotEnv } from '../src/env.js';

test('varsayılanlar', () => {
  const o = parseOptions(['--brand', 'papertrack']);
  assert.equal(o.cmd, 'run');
  assert.equal(o.samples, 3);
  assert.deepEqual(o.questions, [DEFAULT_QUESTION]);
  assert.equal(o.search.size, 0);
  assert.equal(o.providers.length, 4);
});

test('--brand zorunlu', () => {
  assert.throws(() => parseOptions(['run']), /--brand zorunlu/);
});

test('geçersiz komut, servis ve sayı reddedilir', () => {
  assert.throws(() => parseOptions(['nope', '--brand', 'x']), /Bilinmeyen komut/);
  assert.throws(() => parseOptions(['--brand', 'x', '--providers', 'foo']), /Bilinmeyen servis/);
  assert.throws(() => parseOptions(['--brand', 'x', '--samples', '0']), /pozitif/);
});

test('--search all üç batch servisini açar; liste de çalışır', () => {
  assert.deepEqual([...parseOptions(['--brand', 'x', '--search', 'all']).search].sort(), ['anthropic', 'gemini', 'openai']);
  assert.deepEqual([...parseOptions(['--brand', 'x', '--search', 'openai']).search], ['openai']);
});

test('--questions-file: boş satır ve # yorumları atlanır, --q ile birleşir', () => {
  const o = parseOptions(['--brand', 'x', '--q', 'a', '--questions-file', 'f.txt'], () => '# başlık\nb\n\n  c  \n');
  assert.deepEqual(o.questions, ['a', 'b', 'c']);
});

test('--help', () => {
  assert.equal(parseOptions(['--help']).cmd, 'help');
});

test('arama kapalıyken cache anahtarı eski formatla aynı (geriye uyum)', () => {
  const cfg = buildConfig({});
  const opts = parseOptions(['--brand', 'x']);
  const expected = createHash('sha1').update(['openai', 'gpt-4o-mini', 350, 'Q', 0].join('|')).digest('hex');
  assert.equal(keyOf('openai', 'Q', 0, { opts, cfg }), expected);
});

test('arama açıkken anahtar farklı; maxSearches de anahtarı değiştirir', () => {
  const cfg = buildConfig({});
  const off = keyOf('openai', 'Q', 0, { opts: parseOptions(['--brand', 'x']), cfg });
  const on2 = keyOf('openai', 'Q', 0, { opts: parseOptions(['--brand', 'x', '--search', 'openai']), cfg });
  const on3 = keyOf('openai', 'Q', 0, { opts: parseOptions(['--brand', 'x', '--search', 'openai', '--maxSearches', '3']), cfg });
  assert.notEqual(off, on2);
  assert.notEqual(on2, on3);
});

test('model env ile değişince anahtar değişir', () => {
  const opts = parseOptions(['--brand', 'x']);
  assert.notEqual(keyOf('openai', 'Q', 0, { opts, cfg: buildConfig({}) }),
    keyOf('openai', 'Q', 0, { opts, cfg: buildConfig({ OPENAI_MODEL: 'baska' }) }));
});

test('.env ayrıştırma: tırnak, yorum, export; mevcut env ezilmez', () => {
  const v = parseDotEnv('# c\nA=1\nexport B="iki"\nC=\'üç\'\nbozuk satır\n');
  assert.deepEqual(v, { A: '1', B: 'iki', C: 'üç' });
  const env = { A: 'mevcut' };
  // loadDotEnv dosya yoksa 0 döner
  assert.equal(loadDotEnv(env, '/yok/.env'), 0);
  assert.equal(env.A, 'mevcut');
});
