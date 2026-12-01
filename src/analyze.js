import { BATCH_DISCOUNT } from './config.js';

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Marka tespiti, listedeki sıra, atıf ve rakip sayımı: tamamen lokal, LLM maliyeti yok. */
export function makeAnalyzer({ brand, aliases = [], competitors = [] }) {
  const names = [brand, ...aliases].map((s) => s.trim()).filter(Boolean);
  const re = new RegExp(`(${names.map(esc).join('|')})`, 'i');
  return function analyze(text, citations = []) {
    const lines = text.split('\n').filter((l) => /^\s*(\d+[.)]|[-*•]|\*\*)/.test(l));
    const idx = lines.findIndex((l) => re.test(l));
    const lower = text.toLowerCase();
    return {
      mentioned: re.test(text),
      rank: idx >= 0 ? idx + 1 : null,
      cited: citations.some((u) => re.test(u)),
      competitors: competitors.filter((c) => lower.includes(c.toLowerCase())),
    };
  };
}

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
