import { BATCH_DISCOUNT } from '../constants.js';

/**
 * İstek maliyeti ($). Cache'ten gelen sonuç (fresh=false) bu çalıştırmada ücretsizdir.
 * Batch'te token fiyatı yarıya iner; araç (arama) ücretine indirim uygulanıp uygulanmadığı
 * doğrulanmadığı için indirimsiz sayılır.
 */
export function costOf(cfg, p, r, fresh) {
  if (!fresh) return 0;
  const n = r.searches ?? 0;
  const inTok = r.inTok + (cfg[p].extraIn ?? 0) * n;
  const tokens = ((inTok * cfg[p].price[0] + r.outTok * cfg[p].price[1]) / 1e6) * (r.batch ? BATCH_DISCOUNT : 1);
  return tokens + n * (cfg[p].searchFee ?? 0) + (r.batch ? 0 : cfg[p].perRequest ?? 0);
}
