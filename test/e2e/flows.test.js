import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startMock } from '../../tests-support/mock-server.js';
import { parseOptions } from '../../src/cli/options.js';
import { createContext } from '../../src/core/context.js';
import { collect, run, submit } from '../../src/commands/index.js';

async function setup(argv = [], mockOpts) {
  const mock = await startMock(mockOpts);
  const cwd = await mkdtemp(join(tmpdir(), 'visibility-'));
  const env = {
    OPENAI_API_KEY: 'k', GEMINI_API_KEY: 'k', ANTHROPIC_API_KEY: 'k', PERPLEXITY_API_KEY: 'k',
    OPENAI_BASE_URL: `${mock.url}/openai`, GEMINI_BASE_URL: `${mock.url}/gemini`,
    ANTHROPIC_BASE_URL: `${mock.url}/anthropic`, PERPLEXITY_BASE_URL: `${mock.url}/perplexity`,
  };
  const opts = parseOptions(['--brand', 'papertrack', '--samples', '2', '--competitors', 'DocSend', ...argv]);
  const ctx = createContext(opts, { env, cwd, log: () => {}, table: () => {} });
  await ctx.store.init();
  return { mock, ctx, cleanup: async () => { await mock.close(); await rm(cwd, { recursive: true, force: true }); } };
}
const row = (summary, p) => summary.find((s) => s.provider === p);

test('run: 4 servis × 2 sample, marka bulunur, ikinci çalıştırma cache\'ten ücretsiz', async () => {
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
    assert.equal(mock.state.calls.length, calls, 'cache hit: yeni HTTP isteği olmamalı');
  } finally { await cleanup(); }
});

test('submit + collect: batch akışı, bekleyen sonra tamamlanan, batch indirimi', async () => {
  const { mock, ctx, cleanup } = await setup();
  try {
    await submit(ctx);
    const state = await ctx.store.loadState();
    assert.deepEqual(state.map((b) => b.provider).sort(), ['anthropic', 'gemini', 'openai']);
    assert.ok(mock.state.calls.includes('POST /perplexity/chat/completions'), 'Perplexity anlık çalışmalı');

    // aynı submit'i tekrar çalıştırmak çift batch açmamalı
    await submit(ctx);
    assert.equal((await ctx.store.loadState()).length, 3);

    const c1 = await collect(ctx);               // OpenAI henüz in_progress
    assert.equal(c1.pendingBy.openai, 2);
    assert.equal(row(c1.summary, 'gemini').runs, 2);
    assert.equal(row(c1.summary, 'anthropic').runs, 2);

    const c2 = await collect(ctx);               // artık hepsi tamam
    assert.deepEqual(c2.pendingBy, {});
    assert.equal(row(c2.summary, 'openai').runs, 2);
    assert.equal(c2.results.length, 8);
    assert.equal(c2.errors.length, 0);

    // batch maliyeti: (70*0.15 + 100*0.6)/1e6 * 0.5 = 3.525e-5 / istek
    const openaiCost = c2.results.filter((r) => r.p === 'openai').reduce((s, r) => s + r.cost, 0);
    assert.ok(Math.abs(openaiCost - 2 * 3.525e-5) < 1e-9, `openai batch maliyeti: ${openaiCost}`);
  } finally { await cleanup(); }
});

test('arama açık: OpenAI Responses API\'ye gider, aramalar ve atıflar sayılır', async () => {
  const { mock, ctx, cleanup } = await setup(['--search', 'all', '--providers', 'openai,anthropic,gemini']);
  try {
    const out = await run(ctx);
    assert.ok(mock.state.calls.includes('POST /openai/v1/responses'));
    assert.ok(!mock.state.calls.includes('POST /openai/v1/chat/completions'));
    for (const p of ['openai', 'anthropic', 'gemini']) {
      const r = row(out.summary, p);
      assert.equal(r.search, 'on', p);
      assert.equal(r.searches, 2, `${p}: 2 sample × 1 arama`);
      assert.equal(r.cited, 2, `${p}: atıf`);
    }
  } finally { await cleanup(); }
});

test('arama açık + batch: OpenAI batch\'i /v1/responses endpoint\'iyle açılır', async () => {
  const { mock, ctx, cleanup } = await setup(['--search', 'openai,anthropic', '--providers', 'openai,anthropic'], { openaiPendingPolls: 0 });
  try {
    await submit(ctx);
    assert.equal(mock.state.openai.endpoint, '/v1/responses');
    const out = await collect(ctx);
    assert.deepEqual(out.pendingBy, {});
    assert.equal(row(out.summary, 'openai').searches, 2);
    assert.equal(row(out.summary, 'anthropic').searches, 2);
  } finally { await cleanup(); }
});

test('servis hatası diğer servisleri durdurmaz, rapora yazılır', async () => {
  const { ctx, cleanup } = await setup(['--providers', 'openai,perplexity']);
  try {
    ctx.cfg.openai.baseUrl = ctx.cfg.openai.baseUrl.replace('/openai', '/yok'); // 404
    const out = await run(ctx);
    assert.equal(row(out.summary, 'openai').errors, 2);
    assert.equal(row(out.summary, 'perplexity').runs, 2);
  } finally { await cleanup(); }
});
