import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAnalyzer } from '../../src/core/analyze.js';

const analyze = makeAnalyzer({ brand: 'papertrack', aliases: ['paper track', 'papertrack.io'], competitors: ['DocSend', 'Papermark', 'Pitch'] });

test('marka, alias ve rank tespiti', () => {
  const r = analyze('Top tools:\n1. DocSend\n2. Papertrack - tracks reads\n3. Papermark');
  assert.equal(r.mentioned, true);
  assert.equal(r.rank, 2);
  assert.deepEqual(r.competitors, ['DocSend', 'Papermark']);
});

test('alias ve büyük/küçük harf duyarsız eşleşme', () => {
  assert.equal(analyze('Try PAPER TRACK for decks').mentioned, true);
  assert.equal(analyze('see papertrack.io').mentioned, true);
});

test('marka yoksa mentioned=false, rank=null', () => {
  const r = analyze('1. DocSend\n2. Pitch');
  assert.equal(r.mentioned, false);
  assert.equal(r.rank, null);
});

test('atıf (citation) tespiti', () => {
  assert.equal(analyze('x', ['https://papertrack.io/blog']).cited, true);
  assert.equal(analyze('x', ['https://example.com']).cited, false);
});

test('regex özel karakterleri marka adında kaçırılır', () => {
  const a = makeAnalyzer({ brand: 'a.b+c' });
  assert.equal(a('use a.b+c now').mentioned, true);
  assert.equal(a('use aXb+c now').mentioned, false);
});
