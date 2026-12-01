import { buildJobs } from '../core/jobs.js';
import { BATCHABLE, submitBatch } from '../providers/index.js';
import { runSync } from './sync.js';

/** submit: OpenAI/Anthropic/Gemini için batch aç, batch'siz servisleri (Perplexity) anlık çalıştır */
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
      if (inFlight.has(j.key)) continue;                    // zaten bekleyen batch'te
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
    log(`[batch'siz servisler] ${results.length} istek anlık çalıştı, maliyet $` +
      results.reduce((s, r) => s + r.cost, 0).toFixed(5));
  }
  for (const e of errors) log(`HATA [${e.p}]`, e.error);
  log('\nSonuçlar için bir süre sonra: brand-visibility collect (aynı argümanlarla)');
  return { errors };
}
