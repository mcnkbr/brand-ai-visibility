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

test('names only match as whole words', () => {
  const a = makeAnalyzer({ brand: 'track', competitors: ['Pitchbook'] });
  assert.equal(a('we love tracking things').mentioned, false);
  assert.equal(a('xtrack and track2').mentioned, false);
  assert.equal(a('use track.').mentioned, true);
  assert.equal(a("track's docs").mentioned, true);
  assert.deepEqual(a('pitchbooks and Pitchbook2').competitors, []);
});

test('a capitalised common-word competitor is matched case-sensitively', () => {
  const a = makeAnalyzer({ brand: 'papertrack', competitors: ['Pitch', 'Notion', 'DocSend'] });
  assert.deepEqual(a('track who reads your pitch deck, a notion of progress').competitors, []);
  assert.deepEqual(a('1. Pitch - slides\n2. Notion - docs').competitors, ['Pitch', 'Notion']);
  assert.deepEqual(a('pitched it, Pitchfork').competitors, []);
});

test('other competitor names ignore case', () => {
  const a = makeAnalyzer({ brand: 'x', competitors: ['DocSend', 'papermark.com'] });
  assert.deepEqual(a('docsend and PAPERMARK.COM').competitors, ['DocSend', 'papermark.com']);
});

test('--match-case makes the brand case-sensitive too', () => {
  const loose = makeAnalyzer({ brand: 'Pitch' });
  const strict = makeAnalyzer({ brand: 'Pitch', matchCase: true });
  assert.equal(loose('your pitch deck').mentioned, true);
  assert.equal(strict('your pitch deck').mentioned, false);
  assert.equal(strict('1. Pitch - slides').mentioned, true);
});

test('multi-word aliases tolerate extra whitespace, and domains in citations count', () => {
  const a = makeAnalyzer({ brand: 'papertrack', aliases: ['paper track'] });
  assert.equal(a('try paper   track today').mentioned, true);
  assert.equal(a('x', ['https://docs.papertrack.io/start']).cited, true);
  assert.equal(a('x', ['https://notpapertrack.io']).cited, false);
});
