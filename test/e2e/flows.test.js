import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMock } from '../../tests-support/mock-server.js';
import { parseOptions } from '../../src/cli/options.js';
import { createContext } from '../../src/core/context.js';
import { collect, run, submit } from '../../src/commands/index.js';

async function setup(argv = [], mockOpts, ctxOpts = {}) {
  const mock = await startMock(mockOpts);
  const cwd = await mkdtemp(join(tmpdir(), 'visibility-'));
  const env = {
    OPENAI_API_KEY: 'k', GEMINI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', PERPLEXITY_API_KEY: 'k',
    XAI_API_KEY: 'k', DEEPSEEK_API_KEY: 'k',
    OPENAI_BASE_URL: `${mock.url}/openai`, GEMINI_BASE_URL: `${mock.url}/gemini`,
    ANTHROPIC_BASE_URL: `${mock.url}/anthropic`, PERPLEXITY_BASE_URL: `${mock.url}/perplexity`,
    GROK_BASE_URL: `${mock.url}/grok`, DEEPSEEK_BASE_URL: `${mock.url}/deepseek`,
  };
  const opts = parseOptions(['--brand', 'papertrack', '--samples', '2', '--competitors', 'DocSend', ...argv]);
  const sleeps = [];
  const logs = [];
  const ctx = createContext(opts, {
    env, cwd, log: (...a) => logs.push(a.join(' ')), warn: () => {}, table: () => {},
    httpDeps: { sleep: async (ms) => { sleeps.push(ms); }, ...ctxOpts },
  });
  await ctx.store.init();
  return {
    mock, ctx, sleeps, logs,
    cleanup: async () => { await mock.close(); await rm(cwd, { recursive: true, force: true }); },
  };
}
const row = (summary, p) => summary.find((s) => s.provider === p);

test('run: 6 providers x 2 samples, brand is found, second run is served from cache', async () => {
  const { mock, ctx, cleanup } = await setup();
  try {
    const first = await run(ctx);
    for (const p of ctx.opts.providers) {
      assert.equal(row(first.summary, p).runs, 2, p);
      assert.equal(row(first.summary, p).mentionRate, '100%', p);
      assert.equal(row(first.summary, p).avgRank, '2.0', p);
    }
    assert.ok(first.total > 0);
    const calls = mock.state.calls.length;
    const second = await run(ctx);
    assert.equal(second.total, 0);
    assert.equal(mock.state.calls.length, calls, 'cache hits should not make HTTP requests');
  } finally { await cleanup(); }
});

test('submit + collect: pending first, then done, with the batch discount applied', async () => {
  const { mock, ctx, cleanup } = await setup();
  try {
    await submit(ctx);
    const state = await ctx.store.loadState();
    assert.deepEqual(state.map((b) => b.provider).sort(), ['anthropic', 'gemini', 'openai']);
    assert.ok(mock.state.calls.includes('POST /perplexity/chat/completions'), 'Perplexity runs directly');

    // submitting again must not open duplicate batches
    await submit(ctx);
    assert.equal((await ctx.store.loadState()).length, 3);

    const c1 = await collect(ctx); // OpenAI is still in_progress
    assert.equal(c1.pendingBy.openai, 2);
    assert.equal(row(c1.summary, 'gemini').runs, 2);
    assert.equal(row(c1.summary, 'anthropic').runs, 2);

    const c2 = await collect(ctx); // everything finished
    assert.deepEqual(c2.pendingBy, {});
    assert.equal(row(c2.summary, 'openai').runs, 2);
    assert.equal(c2.results.length, 12);
    assert.equal(c2.errors.length, 0);

    // batch cost per request: (70*0.15 + 100*0.6) / 1e6 * 0.5 = 3.525e-5
    const openaiCost = c2.results.filter((r) => r.p === 'openai').reduce((s, r) => s + r.cost, 0);
    assert.ok(Math.abs(openaiCost - 2 * 3.525e-5) < 1e-9, `openai batch cost: ${openaiCost}`);
  } finally { await cleanup(); }
});

test('search on: OpenAI goes through the Responses API, searches and citations are counted', async () => {
  const { mock, ctx, cleanup } = await setup(['--search', 'all', '--providers', 'openai,anthropic,gemini']);
  try {
    const out = await run(ctx);
    assert.ok(mock.state.calls.includes('POST /openai/v1/responses'));
    assert.ok(!mock.state.calls.includes('POST /openai/v1/chat/completions'));
    for (const p of ['openai', 'anthropic', 'gemini']) {
      const r = row(out.summary, p);
      assert.equal(r.search, 'on', p);
      assert.equal(r.searches, 2, `${p}: 2 samples x 1 search`);
      assert.equal(r.cited, 2, `${p}: citations`);
    }
  } finally { await cleanup(); }
});

test('search on + batch: the OpenAI batch is created against /v1/responses', async () => {
  const { mock, ctx, cleanup } = await setup(
    ['--search', 'openai,anthropic', '--providers', 'openai,anthropic'],
    { openaiPendingPolls: 0 },
  );
  try {
    await submit(ctx);
    assert.equal(mock.state.openai.endpoint, '/v1/responses');
    const out = await collect(ctx);
    assert.deepEqual(out.pendingBy, {});
    assert.equal(row(out.summary, 'openai').searches, 2);
    assert.equal(row(out.summary, 'anthropic').searches, 2);
  } finally { await cleanup(); }
});

test('one provider failing does not stop the others, and the errors show up in the report', async () => {
  const { ctx, cleanup } = await setup(['--providers', 'openai,perplexity']);
  try {
    ctx.cfg.openai.baseUrl = ctx.cfg.openai.baseUrl.replace('/openai', '/missing'); // 404
    const out = await run(ctx);
    assert.equal(row(out.summary, 'openai').errors, 2);
    assert.equal(row(out.summary, 'perplexity').runs, 2);
  } finally { await cleanup(); }
});

test('a provider that is flaky for a moment still gives an answer', async () => {
  const { mock, ctx, sleeps, cleanup } = await setup(
    ['--providers', 'perplexity', '--samples', '1'],
    { flaky: { 'POST /perplexity/chat/completions': { times: 2, status: 503 } } },
  );
  try {
    const out = await run(ctx);
    assert.equal(row(out.summary, 'perplexity').runs, 1);
    assert.equal(row(out.summary, 'perplexity').errors, 0);
    assert.equal(mock.state.calls.filter((c) => c === 'POST /perplexity/chat/completions').length, 3);
    assert.equal(sleeps.length, 2);
  } finally { await cleanup(); }
});

test('when retries run out the error is reported and the other providers carry on', async () => {
  const { mock, ctx, cleanup } = await setup(
    ['--providers', 'openai,perplexity', '--samples', '1', '--retries', '1'],
    { flaky: { 'POST /perplexity/chat/completions': { times: 9, status: 503 } } },
  );
  try {
    const out = await run(ctx);
    assert.equal(row(out.summary, 'perplexity').errors, 1);
    assert.equal(row(out.summary, 'perplexity').runs, 0);
    assert.equal(row(out.summary, 'openai').runs, 1);
    assert.equal(mock.state.calls.filter((c) => c === 'POST /perplexity/chat/completions').length, 2);
  } finally { await cleanup(); }
});

test('creating a batch survives a 429 and still creates exactly one batch', async () => {
  const { mock, ctx, cleanup } = await setup(
    ['--providers', 'anthropic', '--samples', '1'],
    { flaky: { 'POST /anthropic/v1/messages/batches': { times: 1, status: 429 } } },
  );
  try {
    await submit(ctx);
    assert.equal(mock.state.calls.filter((c) => c === 'POST /anthropic/v1/messages/batches').length, 2);
    assert.equal((await ctx.store.loadState()).length, 1);
  } finally { await cleanup(); }
});

test('creating a batch is not repeated after a 500, so it cannot be created twice', async () => {
  const { mock, ctx, cleanup } = await setup(
    ['--providers', 'anthropic', '--samples', '1'],
    { flaky: { 'POST /anthropic/v1/messages/batches': { times: 1, status: 500 } } },
  );
  try {
    await submit(ctx);
    assert.equal(mock.state.calls.filter((c) => c === 'POST /anthropic/v1/messages/batches').length, 1);
    assert.equal((await ctx.store.loadState()).length, 0);
  } finally { await cleanup(); }
});

test('requests that fail inside a batch can be resent on their own', async () => {
  const { mock, ctx, logs, cleanup } = await setup(
    ['--providers', 'anthropic'],
    { anthropicErrorCids: ['r1'] },
  );
  try {
    await submit(ctx);
    const first = await collect(ctx);
    assert.equal(first.results.length, 1);
    assert.equal(first.errors.length, 1);
    assert.equal(first.pendingBy.anthropic, 1);
    assert.ok(logs.some((l) => /1 requests failed, run submit again/.test(l)));

    await submit(ctx); // only the missing answer goes out again
    assert.deepEqual(mock.state.anthropic.cids, ['r0']);
    const second = await collect(ctx);
    assert.deepEqual(second.pendingBy, {});
    assert.equal(second.results.length, 2);
  } finally { await cleanup(); }
});

test('a corrupt batch list stops submit before anything is sent', async () => {
  const { mock, ctx, cleanup } = await setup(['--providers', 'anthropic', '--samples', '1']);
  try {
    await writeFile(join(ctx.store.dir, 'batches.json'), '{oops');
    await assert.rejects(submit(ctx), /not valid JSON/);
    assert.equal(mock.state.calls.length, 0);
  } finally { await cleanup(); }
});

test('submit refuses to run while another run holds the lock, and lets go afterwards', async () => {
  const { ctx, cleanup } = await setup(['--providers', 'anthropic', '--samples', '1']);
  try {
    await ctx.store.withLock(async () => {
      await assert.rejects(submit(ctx), /another run is using this folder/);
    });
    await submit(ctx); // lock was released
  } finally { await cleanup(); }
});

test('a small run warns that the rates are rough', async () => {
  const { ctx, logs, cleanup } = await setup(['--providers', 'perplexity', '--samples', '2']);
  try {
    await run(ctx);
    assert.ok(logs.some((l) => l.startsWith('Note:') && /perplexity has fewer than 10 answers/.test(l)));
  } finally { await cleanup(); }
});

test('--format json prints the full payload, --format csv one row per provider', async () => {
  const json = await setup(['--providers', 'openai,perplexity', '--format', 'json']);
  try {
    const outs = [];
    json.ctx.out = (t) => outs.push(t);
    await run(json.ctx);
    const data = JSON.parse(outs.join('\n'));
    assert.equal(data.brand, 'papertrack');
    assert.equal(data.results.length, 4);
    assert.equal(data.summary.length, 2);
  } finally { await json.cleanup(); }

  const csv = await setup(['--providers', 'openai,perplexity', '--format', 'csv']);
  try {
    const outs = [];
    csv.ctx.out = (t) => outs.push(t);
    await run(csv.ctx);
    const lines = outs.join('\n').split('\r\n');
    assert.equal(lines[0], 'provider,model,runs,mentions,mentionRate,ci95Low,ci95High,avgRank,cited,searches,errors,costUSD');
    assert.match(lines[1], /^openai,gpt-4o-mini,2,2,1,/);
    assert.equal(lines.length, 3);
  } finally { await csv.cleanup(); }
});

test('--output writes the csv to a file instead of stdout', async () => {
  const { ctx, cleanup } = await setup(['--providers', 'openai', '--format', 'csv']);
  try {
    const outs = [];
    ctx.out = (t) => outs.push(t);
    ctx.opts.output = join(tmpdir(), `out-${Date.now()}.csv`);
    await run(ctx);
    assert.equal(outs.length, 0);
    assert.match(await readFile(ctx.opts.output, 'utf8'), /^provider,model,runs/);
    await rm(ctx.opts.output, { force: true });
  } finally { await cleanup(); }
});
