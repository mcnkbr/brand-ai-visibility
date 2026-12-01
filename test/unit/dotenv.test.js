import test from 'node:test';
import assert from 'node:assert/strict';
import { loadDotEnv, parseDotEnv } from '../../src/cli/dotenv.js';

test('.env ayrıştırma: tırnak, yorum, export, bozuk satır', () => {
  const v = parseDotEnv('# c\nA=1\nexport B="iki"\nC=\'üç\'\nbozuk satır\n');
  assert.deepEqual(v, { A: '1', B: 'iki', C: 'üç' });
});

test('dosya yoksa 0 döner ve mevcut env ezilmez', () => {
  const env = { A: 'mevcut' };
  assert.equal(loadDotEnv(env, '/yok/.env'), 0);
  assert.equal(env.A, 'mevcut');
});
