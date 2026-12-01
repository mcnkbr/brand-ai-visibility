export const isSearch = (opts, p) => opts.search.has(p);
// Arama açıkken ara turlar çıktı bütçesini tükettiği için token sınırını yükselt.
export const maxTok = (opts, p) => (isSearch(opts, p) ? Math.max(opts.maxTokens, 800) : opts.maxTokens);
