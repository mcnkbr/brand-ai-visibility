import { costOf } from './cost.js';
import { keyOf } from './store.js';

/** soru × servis × sample kombinasyonları (her biri bir cache anahtarına sahip) */
export function buildJobs(ctx) {
  const { opts } = ctx;
  return opts.questions.flatMap((q) => opts.providers.flatMap((p) =>
    Array.from({ length: opts.samples }, (_, i) => ({ q, p, i, key: keyOf(p, q, i, ctx) }))));
}

/** Ham servis cevabını analiz edilmiş sonuca çevirir */
export const toResult = (ctx, j, r, fresh) => ({
  p: j.p, q: j.q, i: j.i, searches: r.searches ?? 0, ...ctx.analyze(r.text, r.citations),
  cost: costOf(ctx.cfg, j.p, r, fresh), cached: !fresh, text: r.text, citations: r.citations,
});
