import { BATCHABLE } from './config.js';
import { costOf } from './analyze.js';
import { keyOf } from './cache.js';
import { collectBatch, submitBatch, syncCall } from './providers.js';
import { report } from './report.js';

const groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ??= []).push(x), m), {});

/** soru × servis × sample kombinasyonları */
export function buildJobs(ctx) {
  const { opts } = ctx;
  return opts.questions.flatMap((q) => opts.providers.flatMap((p) =>
    Array.from({ length: opts.samples }, (_, i) => ({ q, p, i, key: keyOf(p, q, i, ctx) }))));
}

const toResult = (ctx, j, r, fresh) => ({
  p: j.p, q: j.q, i: j.i, searches: r.searches ?? 0, ...ctx.analyze(r.text, r.citations),
  cost: costOf(ctx.cfg, j.p, r, fresh), cached: !fresh, text: r.text, citations: r.citations,
});

async function cachedSync(ctx, j) {
  const c = ctx.opts.fresh ? null : await ctx.store.read(j.key);
  if (c) return { r: c, fresh: false };
  const r = await syncCall(j.p, j.q, ctx);
  await ctx.store.write(j.key, r);
  return { r, fresh: true };
}

// Servis başına sıralı, servisler arası paralel (rate limit dostu)
async function runSync(ctx, list) {
  const results = [], errors = [];
  await Promise.all(Object.entries(groupBy(list, (j) => j.p)).map(async ([p, js]) => {
    for (const j of js) {
      try { const { r, fresh } = await cachedSync(ctx, j); results.push(toResult(ctx, j, r, fresh)); }
      catch (e) { errors.push({ p, error: String(e.message || e) }); }
    }
  }));
  return { results, errors };
}

/** run: hepsi anlık */
export async function run(ctx) {
  const { results, errors } = await runSync(ctx, buildJobs(ctx));
  return report(ctx, results, errors);
}

/** submit: OpenAI/Anthropic/Gemini için batch aç, Perplexity'yi anlık çalıştır */
export async function submit(ctx) {
  const { opts, store, log } = ctx;
  const jobs = buildJobs(ctx);
  const state = await store.loadState();
  const inFlight = new Set(state.filter((b) => b.status === 'pending')
    .flatMap((b) => Object.values(b.map).map((m) => m.key)));
  const errors = [];

  for (const p of opts.providers.filter((x) => BATCHABLE.includes(x))) {
    const todo = [];
    for (const j of jobs.filter((x) => x.p === p)) {
      if (inFlight.has(j.key)) continue;                  // zaten bekleyen batch'te
      if (!opts.fresh && await store.read(j.key)) continue; // zaten cache'te
      todo.push(j);
    }
    if (!todo.length) { log(`[${p}] gönderilecek yeni istek yok`); continue; }
    const reqs = todo.map((j, n) => ({ cid: `r${n}`, q: j.q }));
    try {
      const id = await submitBatch(p, reqs, ctx);
      state.push({ provider: p, model: ctx.cfg[p].model, id, status: 'pending', createdAt: new Date().toISOString(),
        map: Object.fromEntries(todo.map((j, n) => [`r${n}`, { q: j.q, i: j.i, key: j.key }])) });
      await store.saveState(state);
      log(`[${p}] ${reqs.length} istek batch olarak gönderildi: ${id}`);
    } catch (e) { errors.push({ p, error: String(e.message || e) }); }
  }

  const syncJobs = jobs.filter((j) => !BATCHABLE.includes(j.p));
  if (syncJobs.length) {
    const { results, errors: e2 } = await runSync(ctx, syncJobs);
    errors.push(...e2);
    log(`[perplexity] ${results.length} istek anlık çalıştı, maliyet $` +
      results.reduce((s, r) => s + r.cost, 0).toFixed(5));
  }
  for (const e of errors) log(`HATA [${e.p}]`, e.error);
  log('\nSonuçlar için bir süre sonra: brand-visibility collect (aynı argümanlarla)');
  return { errors };
}

/** collect: bekleyen batch'leri yokla, biteni cache'e yaz, raporu bas */
export async function collect(ctx) {
  const { store, log } = ctx;
  const state = await store.loadState();
  const fresh = new Set(), errors = [];

  for (const b of state.filter((x) => x.status === 'pending')) {
    try {
      const res = await collectBatch(b.provider, b.id, Object.keys(b.map), ctx);
      if (res.status === 'pending') { log(`[${b.provider}] ${b.id} -> bekliyor (${res.note})`); continue; }
      if (res.status === 'failed') { b.status = 'failed'; log(`[${b.provider}] ${b.id} -> başarısız (${res.note})`); continue; }
      for (const [cid, m] of Object.entries(b.map)) {
        const r = res.results[cid];
        if (!r || r.error) { errors.push({ p: b.provider, error: `${cid}: ${r?.error ?? 'sonuç yok'}` }); continue; }
        await store.write(m.key, { ...r, batch: true });
        fresh.add(m.key);
      }
      b.status = 'done';
      log(`[${b.provider}] ${b.id} -> tamamlandı`);
    } catch (e) { errors.push({ p: b.provider, error: String(e.message || e) }); }
  }
  await store.saveState(state);

  const results = [], pendingBy = {};
  for (const j of buildJobs(ctx)) {
    const c = await store.read(j.key);
    if (c) results.push(toResult(ctx, j, c, fresh.has(j.key)));
    else pendingBy[j.p] = (pendingBy[j.p] ?? 0) + 1;
  }
  const rep = await report(ctx, results, errors, pendingBy);
  return { ...rep, results, errors, pendingBy };
}
