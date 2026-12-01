import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAnalyzer } from '../../src/core/analyze.js';

const analyze = makeAnalyzer({
  brand: 'papertrack',
  aliases: ['paper track', 'papertrack.io'],
  competitors: ['DocSend', 'Papermark', 'Pitch'],
});

test('finds the brand and its position in the list', () => {
  const r = analyze('Top tools:\n1. DocSend\n2. Papertrack - tracks reads\n3. Papermark');
  assert.equal(r.mentioned, true);
  assert.equal(r.rank, 2);
  assert.deepEqual(r.competitors, ['DocSend', 'Papermark']);
});

test('aliases match, ignoring case', () => {
  assert.equal(analyze('Try PAPER TRACK for decks').mentioned, true);
  assert.equal(analyze('see papertrack.io').mentioned, true);
});

test('no brand means mentioned=false and no rank', () => {
  const r = analyze('1. DocSend\n2. Pitch');
  assert.equal(r.mentioned, false);
  assert.equal(r.rank, null);
});

test('detects the brand in citations', () => {
  assert.equal(analyze('x', ['https://papertrack.io/blog']).cited, true);
  assert.equal(analyze('x', ['https://example.com']).cited, false);
});

test('regex characters in the brand name are escaped', () => {
  const a = makeAnalyzer({ brand: 'a.b+c' });
  assert.equal(a('use a.b+c now').mentioned, true);
  assert.equal(a('use aXb+c now').mentioned, false);
});
