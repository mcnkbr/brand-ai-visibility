import test from 'node:test';
import assert from 'node:assert/strict';
import { pct, samplesFor, wilson } from '../../src/core/stats.js';

const near = (a, b, eps = 0.002) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('wilson: 2 of 3 is a very wide interval', () => {
  const ci = wilson(2, 3);
  near(ci.low, 0.208);
  near(ci.high, 0.939);
});

test('wilson stays inside 0..1 and is not degenerate at the edges', () => {
  const none = wilson(0, 10);
  assert.equal(none.low, 0);
  near(none.high, 0.278);
  const all = wilson(10, 10);
  near(all.low, 0.722);
  assert.equal(all.high, 1);
});

test('wilson narrows as the sample grows', () => {
  const small = wilson(5, 10);
  const big = wilson(50, 100);
  assert.ok(big.high - big.low < small.high - small.low);
  near(big.low, 0.404);
  near(big.high, 0.596);
});

test('wilson has nothing to say about zero answers', () => {
  assert.equal(wilson(0, 0), null);
});

test('samplesFor gives the usual worst-case numbers', () => {
  assert.equal(samplesFor(0.15), 43);
  assert.equal(samplesFor(0.1), 97);
  assert.equal(samplesFor(0.05), 385);
});

test('pct rounds to whole points', () => {
  assert.equal(pct(0.666), 67);
  assert.equal(pct(0.004), 0);
});
