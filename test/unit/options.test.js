import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions } from '../../src/cli/options.js';
import { DEFAULT_QUESTION } from '../../src/constants.js';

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
