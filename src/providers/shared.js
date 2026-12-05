import { SYSTEM } from '../constants.js';

export const isSearch = (opts, p) => opts.search.has(p);
// search rounds eat into the output budget, so allow more tokens when it's on
export const maxTok = (opts, p) => (isSearch(opts, p) ? Math.max(opts.maxTokens, 800) : opts.maxTokens);

// Shared by providers that speak the plain OpenAI-style /chat/completions format without web search.
export const chatBody = (model, maxTokens, q) => ({ model, max_tokens: maxTokens,
  messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: q }] });
export const chatParse = (d) => ({ text: d.choices[0].message.content, citations: [], searches: 0,
  inTok: d.usage?.prompt_tokens ?? 0, outTok: d.usage?.completion_tokens ?? 0 });
