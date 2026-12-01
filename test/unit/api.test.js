import test from 'node:test';
import assert from 'node:assert/strict';
import * as api from '../../src/index.js';

test('genel API dışa aktarımları', () => {
  for (const name of ['parseOptions', 'createContext', 'buildConfig', 'makeAnalyzer', 'costOf', 'run', 'submit', 'collect'])
    assert.equal(typeof api[name], 'function', name);
  assert.ok(api.PROVIDERS.openai);
});
