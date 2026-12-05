import test from 'node:test';
import assert from 'node:assert/strict';
import { BATCHABLE, KEY_ENV, PROVIDERS, PROVIDER_NAMES } from '../../src/providers/index.js';
import { buildConfig } from '../../src/core/config.js';

test('registered providers', () => {
  assert.deepEqual(PROVIDER_NAMES, ['openai', 'gemini', 'anthropic', 'perplexity', 'grok', 'deepseek']);
  assert.deepEqual(BATCHABLE, ['openai', 'gemini', 'anthropic']);
  assert.equal(KEY_ENV.gemini, 'GEMINI_API_KEY');
  assert.equal(KEY_ENV.grok, 'XAI_API_KEY');
});

for (const [name, a] of Object.entries(PROVIDERS)) {
  test(`${name} implements the adapter interface`, () => {
    assert.equal(a.name, name, 'name must match the registry key');
    assert.equal(typeof a.keyEnv, 'string');
    assert.equal(typeof a.batchable, 'boolean');
    for (const fn of ['headers', 'syncUrl', 'body', 'parse']) assert.equal(typeof a[fn], 'function', fn);
    const d = a.defaults;
    for (const k of ['modelEnv', 'model', 'baseUrlEnv', 'baseUrl']) assert.equal(typeof d[k], 'string', `defaults.${k}`);
    assert.ok(Array.isArray(d.price) && d.price.length === 2, 'defaults.price is [input, output]');
    // batch support means both batch functions exist
    assert.equal(typeof a.submitBatch === 'function', a.batchable);
    assert.equal(typeof a.collectBatch === 'function', a.batchable);
  });
}

test('buildConfig: env overrides model and base URL, trailing slash is dropped', () => {
  const cfg = buildConfig({ OPENAI_MODEL: 'm', OPENAI_BASE_URL: 'http://x/' });
  assert.equal(cfg.openai.model, 'm');
  assert.equal(cfg.openai.baseUrl, 'http://x');
  assert.equal(cfg.gemini.model, 'gemini-2.5-flash-lite');
  assert.equal(cfg.openai.modelEnv, undefined, 'env var names should not leak into cfg');
});
