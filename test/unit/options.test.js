import test from 'node:test';
import assert from 'node:assert/strict';
import { parseOptions } from '../../src/cli/options.js';
import { DEFAULT_QUESTION } from '../../src/constants.js';

test('defaults', () => {
  const o = parseOptions(['--brand', 'papertrack']);
  assert.equal(o.cmd, 'run');
  assert.equal(o.samples, 3);
  assert.deepEqual(o.questions, [DEFAULT_QUESTION]);
  assert.equal(o.search.size, 0);
  assert.equal(o.providers.length, 4);
});

test('--brand is required', () => {
  assert.throws(() => parseOptions(['run']), /--brand is required/);
});

test('rejects bad commands, providers and numbers', () => {
  assert.throws(() => parseOptions(['nope', '--brand', 'x']), /Unknown command/);
  assert.throws(() => parseOptions(['--brand', 'x', '--providers', 'foo']), /Unknown provider/);
  assert.throws(() => parseOptions(['--brand', 'x', '--samples', '0']), /positive integer/);
});

test('--search all covers the three batch providers, a list works too', () => {
  assert.deepEqual([...parseOptions(['--brand', 'x', '--search', 'all']).search].sort(), ['anthropic', 'gemini', 'openai']);
  assert.deepEqual([...parseOptions(['--brand', 'x', '--search', 'openai']).search], ['openai']);
});

test('--questions-file skips blank lines and # comments, and merges with --q', () => {
  const o = parseOptions(['--brand', 'x', '--q', 'a', '--questions-file', 'f.txt'], () => '# header\nb\n\n  c  \n');
  assert.deepEqual(o.questions, ['a', 'b', 'c']);
});

test('--help', () => {
  assert.equal(parseOptions(['--help']).cmd, 'help');
});
