import test from 'node:test';
import assert from 'node:assert/strict';
import { toCsv } from '../../src/core/export.js';

test('toCsv escapes commas, quotes and newlines, and leaves empty cells empty', () => {
  const out = toCsv([{ a: 'x,y', b: 'say "hi"', c: 'l1\nl2', d: null, e: 0 }]);
  assert.equal(out, 'a,b,c,d,e\r\n"x,y","say ""hi""","l1\nl2",,0\r\n');
});

test('toCsv of nothing is empty', () => assert.equal(toCsv([]), ''));
