import { writeAtomic } from '../lib/fs.js';
import { isSearch } from '../providers/index.js';
import { MIN_USEFUL_N, pct, samplesFor, wilson } from './stats.js';

const interval = (hits, n) => {
  const ci = wilson(hits, n);
  return ci ? `${pct(ci.low)}-${pct(ci.high)}%` : '-';
};
const rate = (hits, n) => (n ? `${pct(hits / n)}%` : '-');

// mention rate with its 95% interval, for one slice of the results
function slice(rs) {
  const n = rs.length;
  const mentions = rs.filter((r) => r.mentioned).length;
  const ci = wilson(mentions, n);
  return { n, mentions, rate: n ? mentions / n : null, ci95: ci ? [ci.low, ci.high] : null };
}

export async function report(ctx, results, errors = [], pendingBy = {}) {
  const { opts, cfg, log, table } = ctx;

  const summary = opts.providers.map((p) => {
    const rs = results.filter((r) => r.p === p);
    const s = slice(rs);
    const ranks = rs.filter((r) => r.mentioned).map((r) => r.rank).filter(Boolean);
    return {
      provider: p, model: cfg[p].model,
      search: isSearch(opts, p) ? 'on' : (p === 'perplexity' ? 'always' : 'off'),
      runs: s.n, pending: pendingBy[p] ?? 0, searches: rs.reduce((t, r) => t + r.searches, 0),
      errors: errors.filter((e) => e.p === p).length,
      mentionRate: rate(s.mentions, s.n),
      ci95: interval(s.mentions, s.n),
      avgRank: ranks.length ? (ranks.reduce((t, x) => t + x, 0) / ranks.length).toFixed(1) : '-',
      cited: rs.filter((r) => r.cited).length,
      costUSD: rs.reduce((t, r) => t + r.cost, 0).toFixed(5),
    };
  });

  const stats = opts.providers.map((p) => ({ provider: p, ...slice(results.filter((r) => r.p === p)) }));
  const byQuestion = opts.questions.flatMap((q) => opts.providers.map((p) => ({
    question: q, provider: p, ...slice(results.filter((r) => r.p === p && r.q === q)),
  })));
  const total = results.reduce((t, r) => t + r.cost, 0);

  log(`\nBrand: ${opts.brand} | Questions: ${opts.questions.length} | Samples: ${opts.samples}\n`);
  table(summary);

  if (opts.byQuestion) {
    table(byQuestion.filter((x) => x.n).map((x) => ({
      question: x.question.length > 50 ? `${x.question.slice(0, 47)}...` : x.question,
      provider: x.provider, runs: x.n, mentionRate: rate(x.mentions, x.n), ci95: interval(x.mentions, x.n),
    })));
  }

  // small samples are the main way these numbers mislead, so say so
  const thin = stats.filter((s) => s.n > 0 && s.n < MIN_USEFUL_N).map((s) => s.provider);
  if (thin.length) {
    let note = `Note: ${thin.join(', ')} ${thin.length > 1 ? 'have' : 'has'} fewer than ${MIN_USEFUL_N} answers, so the mention rate is rough ` +
      `(look at the 95% interval). About ${samplesFor(0.15)} answers would narrow it to roughly +/-15 points.`;
    if (opts.questions.length > 1 && !opts.byQuestion) note += ' Rates pool all questions, use --by-question to see them one by one.';
    log(note);
  }

  if (opts.competitors.length) {
    const cnt = {};
    for (const r of results) for (const c of r.competitors) cnt[c] = (cnt[c] ?? 0) + 1;
    log('Competitor mentions:', cnt);
  }
  log('Cost of this run: $' + total.toFixed(5));
  for (const e of errors) log(`ERROR [${e.p}]`, e.error);
  await writeAtomic(ctx.store.resultsPath,
    JSON.stringify({ brand: opts.brand, summary, stats, byQuestion, results, errors }, null, 2));
  log(`Details: ${ctx.store.resultsPath}`);
  return { summary, stats, byQuestion, total };
}
