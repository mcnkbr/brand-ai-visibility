import { buildJobs } from '../core/jobs.js';
import { BATCHABLE, submitBatch } from '../providers/index.js';
import { runSync } from './sync.js';

/** submit: open batches for OpenAI/Anthropic/Gemini, run providers without batch (Perplexity) directly */
export const submit = (ctx) => ctx.store.withLock(() => doSubmit(ctx));

async function doSubmit(ctx) {
  const { opts, store, log } = ctx;
  const jobs = buildJobs(ctx);
  const state = await store.loadState();
  const inFlight = new Set(state.filter((b) => b.status === 'pending')
    .flatMap((b) => Object.values(b.map).map((m) => m.key)));
  const errors = [];

  for (const p of opts.providers.filter((x) => BATCHABLE.includes(x))) {
    const todo = [];
    for (const j of jobs.filter((x) => x.p === p)) {
      if (inFlight.has(j.key)) continue;                    // already in a pending batch
      if (!opts.fresh && await store.read(j.key)) continue; // already cached
      todo.push(j);
    }
    if (!todo.length) { log(`[${p}] nothing new to send`); continue; }
    const reqs = todo.map((j, n) => ({ cid: `r${n}`, q: j.q }));
    try {
      const id = await submitBatch(p, reqs, ctx);
      state.push({ provider: p, model: ctx.cfg[p].model, id, status: 'pending', createdAt: new Date().toISOString(),
        map: Object.fromEntries(todo.map((j, n) => [`r${n}`, { q: j.q, i: j.i, key: j.key }])) });
      await store.saveState(state);
      log(`[${p}] sent ${reqs.length} requests as a batch: ${id}`);
    } catch (e) { errors.push({ p, error: String(e.message || e) }); }
  }

  const syncJobs = jobs.filter((j) => !BATCHABLE.includes(j.p));
  if (syncJobs.length) {
    const { results, errors: e2 } = await runSync(ctx, syncJobs);
    errors.push(...e2);
    log(`[no-batch providers] ran ${results.length} requests directly, cost $` +
      results.reduce((s, r) => s + r.cost, 0).toFixed(5));
  }
  for (const e of errors) log(`ERROR [${e.p}]`, e.error);
  log('\nRun collect later (same arguments) to fetch the results');
  return { errors };
}
