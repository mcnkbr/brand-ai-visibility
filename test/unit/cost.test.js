import test from 'node:test';
import assert from 'node:assert/strict';
import { costOf } from '../../src/core/cost.js';
import { buildConfig } from '../../src/core/config.js';

const cfg = buildConfig({});
const base = { inTok: 70, outTok: 300 };

test('a cached result is free', () => {
  assert.equal(costOf(cfg, 'openai', base, false), 0);
});

test('plain cost is token price, plus the flat fee for Perplexity', () => {
  assert.ok(Math.abs(costOf(cfg, 'openai', base, true) - 0.0001905) < 1e-9);
  assert.ok(Math.abs(costOf(cfg, 'perplexity', base, true) - (0.00037 + 0.005)) < 1e-9);
});

test('batch halves the token cost and has no flat fee', () => {
  const full = costOf(cfg, 'openai', base, true);
  assert.ok(Math.abs(costOf(cfg, 'openai', { ...base, batch: true }, true) - full / 2) < 1e-12);
});

test('search adds the tool fee and the fixed extra input tokens for OpenAI', () => {
  const c = costOf(cfg, 'openai', { ...base, searches: 2 }, true);
  const expected = ((70 + 16000) * 0.15 + 300 * 0.6) / 1e6 + 2 * 0.01;
  assert.ok(Math.abs(c - expected) < 1e-9);
});
