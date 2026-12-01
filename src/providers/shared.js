export const isSearch = (opts, p) => opts.search.has(p);
// search rounds eat into the output budget, so allow more tokens when it's on
export const maxTok = (opts, p) => (isSearch(opts, p) ? Math.max(opts.maxTokens, 800) : opts.maxTokens);
