import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDotEnv, parseDotEnv } from '../../src/cli/dotenv.js';

test('parses quotes, comments and export, and skips junk lines', () => {
  const v = parseDotEnv('# c\nA=1\nexport B="two"\nC=\'three\'\nnot a var line\n');
  assert.deepEqual(v, { A: '1', B: 'two', C: 'three' });
});

test('returns 0 when the file is missing and leaves existing env alone', () => {
  const env = { A: 'existing' };
  assert.equal(loadDotEnv(env, '/nope/.env'), 0);
  assert.equal(env.A, 'existing');
});
