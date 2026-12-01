import test from 'node:test';
import assert from 'node:assert/strict';
import { costOf, makeAnalyzer } from '../src/analyze.js';
import { buildConfig } from '../src/config.js';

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

const cfg = buildConfig({});
const base = { inTok: 70, outTok: 300 };

test('cache sonucu bu çalıştırmada ücretsiz', () => {
  assert.equal(costOf(cfg, 'openai', base, false), 0);
});

test('anlık maliyet: token fiyatı + Perplexity sabit ücreti', () => {
  assert.ok(Math.abs(costOf(cfg, 'openai', base, true) - 0.0001905) < 1e-9);
  assert.ok(Math.abs(costOf(cfg, 'perplexity', base, true) - (0.00037 + 0.005)) < 1e-9);
});

test('batch: token maliyeti yarıya iner, sabit istek ücreti yok', () => {
  const full = costOf(cfg, 'openai', base, true);
  assert.ok(Math.abs(costOf(cfg, 'openai', { ...base, batch: true }, true) - full / 2) < 1e-12);
});

test('arama maliyeti: araç ücreti + OpenAI sabit ek input token', () => {
  const c = costOf(cfg, 'openai', { ...base, searches: 2 }, true);
  const expected = ((70 + 16000) * 0.15 + 300 * 0.6) / 1e6 + 2 * 0.01;
  assert.ok(Math.abs(c - expected) < 1e-9);
});
