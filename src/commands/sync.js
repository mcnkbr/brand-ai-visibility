import { toResult } from '../core/jobs.js';
import { syncCall } from '../providers/index.js';

export const groupBy = (arr, f) => arr.reduce((m, x) => ((m[f(x)] ??= []).push(x), m), {});

async function cachedSync(ctx, j) {
  const c = ctx.opts.fresh ? null : await ctx.store.read(j.key);
  if (c) return { r: c, fresh: false };
  const r = await syncCall(j.p, j.q, ctx);
  await ctx.store.write(j.key, r);
  return { r, fresh: true };
}

/** Servis başına sıralı, servisler arası paralel (rate limit dostu). Hata bir servisi durdurmaz. */
export async function runSync(ctx, list) {
  const results = [], errors = [];
  await Promise.all(Object.entries(groupBy(list, (j) => j.p)).map(async ([p, js]) => {
    for (const j of js) {
      try { const { r, fresh } = await cachedSync(ctx, j); results.push(toResult(ctx, j, r, fresh)); }
      catch (e) { errors.push({ p, error: String(e.message || e) }); }
    }
  }));
  return { results, errors };
}
