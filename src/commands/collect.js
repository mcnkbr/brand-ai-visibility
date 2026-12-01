import { buildJobs, toResult } from '../core/jobs.js';
import { report } from '../core/report.js';
import { collectBatch } from '../providers/index.js';

/** collect: poll pending batches, cache the finished ones, print the report */
export async function collect(ctx) {
  const { store, log } = ctx;
  const state = await store.loadState();
  const fresh = new Set(), errors = [];

  for (const b of state.filter((x) => x.status === 'pending')) {
    try {
      const res = await collectBatch(b.provider, b.id, Object.keys(b.map), ctx);
      if (res.status === 'pending') { log(`[${b.provider}] ${b.id} -> still running (${res.note})`); continue; }
      if (res.status === 'failed') { b.status = 'failed'; log(`[${b.provider}] ${b.id} -> failed (${res.note})`); continue; }
      for (const [cid, m] of Object.entries(b.map)) {
        const r = res.results[cid];
        if (!r || r.error) { errors.push({ p: b.provider, error: `${cid}: ${r?.error ?? 'no result'}` }); continue; }
        await store.write(m.key, { ...r, batch: true });
        fresh.add(m.key);
      }
      b.status = 'done';
      log(`[${b.provider}] ${b.id} -> done`);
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
