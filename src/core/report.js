import { writeFile } from 'node:fs/promises';
import { isSearch } from '../providers/index.js';

export async function report(ctx, results, errors = [], pendingBy = {}) {
  const { opts, cfg, log, table } = ctx;
  const summary = opts.providers.map((p) => {
    const rs = results.filter((r) => r.p === p);
    const hit = rs.filter((r) => r.mentioned);
    const ranks = hit.map((r) => r.rank).filter(Boolean);
    return {
      provider: p, model: cfg[p].model,
      search: isSearch(opts, p) ? 'on' : (p === 'perplexity' ? 'always' : 'off'),
      runs: rs.length, pending: pendingBy[p] ?? 0, searches: rs.reduce((s, r) => s + r.searches, 0),
      errors: errors.filter((e) => e.p === p).length,
      mentionRate: rs.length ? `${Math.round((hit.length / rs.length) * 100)}%` : '-',
      avgRank: ranks.length ? (ranks.reduce((s, x) => s + x, 0) / ranks.length).toFixed(1) : '-',
      cited: rs.filter((r) => r.cited).length,
      costUSD: rs.reduce((s, r) => s + r.cost, 0).toFixed(5),
    };
  });
  const total = results.reduce((s, r) => s + r.cost, 0);

  log(`\nBrand: ${opts.brand} | Sorular: ${opts.questions.length} | Sample: ${opts.samples}\n`);
  table(summary);
  if (opts.competitors.length) {
    const cnt = {};
    for (const r of results) for (const c of r.competitors) cnt[c] = (cnt[c] ?? 0) + 1;
    log('Rakip geçiş sayıları:', cnt);
  }
  log('Bu çalıştırmanın maliyeti: $' + total.toFixed(5));
  for (const e of errors) log(`HATA [${e.p}]`, e.error);
  await writeFile(ctx.store.resultsPath, JSON.stringify({ brand: opts.brand, summary, results, errors }, null, 2));
  log(`Detay: ${ctx.store.resultsPath}`);
  return { summary, total };
}
