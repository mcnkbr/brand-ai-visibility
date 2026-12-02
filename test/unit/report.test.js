import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseOptions } from '../../src/cli/options.js';
import { createContext } from '../../src/core/context.js';
import { report } from '../../src/core/report.js';

// fake results for one provider: `hits` of `n` answers mention the brand
const results = (p, q, n, hits) => Array.from({ length: n }, (_, i) => ({
  p, q, i, mentioned: i < hits, rank: i < hits ? 2 : null, cited: false, competitors: [], searches: 0, cost: 0.001,
}));

async function run(argv, rs) {
  const cwd = await mkdtemp(join(tmpdir(), 'report-'));
  const logs = [];
  const tables = [];
  const opts = parseOptions(['--brand', 'x', '--providers', 'openai,gemini', ...argv]);
  const ctx = createContext(opts, { cwd, log: (...a) => logs.push(a.join(' ')), table: (t) => tables.push(t), warn: () => {} });
  await ctx.store.init();
  const out = await report(ctx, rs);
  const json = JSON.parse(await readFile(ctx.store.resultsPath, 'utf8'));
  await rm(cwd, { recursive: true, force: true });
  return { out, logs, tables, json };
}
const Q = 'q1';

test('shows the 95% interval next to the rate', async () => {
  const { tables } = await run([], [...results('openai', Q, 3, 2), ...results('gemini', Q, 40, 20)]);
  const [openai, gemini] = tables[0];
  assert.equal(openai.mentionRate, '67%');
  assert.equal(openai.ci95, '21-94%');
  assert.equal(gemini.mentionRate, '50%');
  assert.equal(gemini.ci95, '35-65%');
});

test('warns about providers with too few answers and says how many would help', async () => {
  const { logs } = await run([], [...results('openai', Q, 3, 2), ...results('gemini', Q, 40, 20)]);
  const note = logs.find((l) => l.startsWith('Note:'));
  assert.ok(note, 'expected a warning');
  assert.match(note, /openai has fewer than 10 answers/);
  assert.doesNotMatch(note, /gemini/);
  assert.match(note, /about 43 answers/i);
});

test('no warning once every provider has enough answers', async () => {
  const { logs } = await run([], [...results('openai', Q, 12, 6), ...results('gemini', Q, 40, 20)]);
  assert.equal(logs.some((l) => l.startsWith('Note:')), false);
});

test('a provider with no answers is neither warned about nor given an interval', async () => {
  const { tables, logs } = await run([], results('openai', Q, 12, 6));
  assert.equal(tables[0][1].ci95, '-');
  assert.equal(tables[0][1].mentionRate, '-');
  assert.equal(logs.some((l) => l.startsWith('Note:')), false);
});

test('with several questions the warning points at --by-question', async () => {
  const rs = [...results('openai', 'q1', 3, 3), ...results('openai', 'q2', 3, 0)];
  const { logs } = await run(['--q', 'q1', '--q', 'q2'], rs);
  assert.match(logs.find((l) => l.startsWith('Note:')), /--by-question/);
});

test('--by-question prints a table per question and provider', async () => {
  const rs = [...results('openai', 'q1', 4, 4), ...results('openai', 'q2', 4, 0)];
  const { tables } = await run(['--q', 'q1', '--q', 'q2', '--by-question'], rs);
  assert.equal(tables.length, 2);
  const rows = tables[1];
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((r) => [r.question, r.mentionRate]), [['q1', '100%'], ['q2', '0%']]);
});

test('results.json carries the numbers, not just the formatted strings', async () => {
  const { json } = await run(['--q', 'q1'], [...results('openai', 'q1', 4, 1)]);
  const s = json.stats.find((x) => x.provider === 'openai');
  assert.equal(s.n, 4);
  assert.equal(s.mentions, 1);
  assert.equal(s.rate, 0.25);
  assert.equal(s.ci95.length, 2);
  assert.ok(s.ci95[0] < 0.25 && s.ci95[1] > 0.25);
  assert.ok(json.byQuestion.length > 0);
});
