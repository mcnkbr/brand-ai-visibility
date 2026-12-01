import { BATCH_DISCOUNT } from '../constants.js';

/**
 * Cost of one request in USD. A cached result (fresh=false) costs nothing in this run.
 * Batch halves the token price. The search fee is not discounted because it's unclear
 * whether batch pricing applies to it.
 */
export function costOf(cfg, p, r, fresh) {
  if (!fresh) return 0;
  const n = r.searches ?? 0;
  const inTok = r.inTok + (cfg[p].extraIn ?? 0) * n;
  const tokens = ((inTok * cfg[p].price[0] + r.outTok * cfg[p].price[1]) / 1e6) * (r.batch ? BATCH_DISCOUNT : 1);
  return tokens + n * (cfg[p].searchFee ?? 0) + (r.batch ? 0 : cfg[p].perRequest ?? 0);
}
