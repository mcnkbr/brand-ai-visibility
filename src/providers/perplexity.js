import { SYSTEM } from '../constants.js';

// Perplexity her istekte arama yapar. Batch'i ayrı bir Agent API üzerinden çalışıyor ve
// ayrı bir indirimi yok; bu yüzden batchable=false (anlık çalıştırılır).
export const perplexity = {
  name: 'perplexity',
  keyEnv: 'PERPLEXITY_API_KEY',
  batchable: false,
  defaults: {
    modelEnv: 'PERPLEXITY_MODEL', model: 'sonar',
    baseUrlEnv: 'PERPLEXITY_BASE_URL', baseUrl: 'https://api.perplexity.ai',
    price: [1.0, 1.0],    // $/1M token – YAKLAŞIK
    perRequest: 0.005,    // istek başı sabit ücret – tahmini
  },
  headers: (env) => ({ authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }),
  syncUrl: ({ cfg }) => `${cfg.perplexity.baseUrl}/chat/completions`,
  body: (q, { opts, cfg }) => ({ model: cfg.perplexity.model, max_tokens: opts.maxTokens,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: q }] }),
  parse: (d) => ({ text: d.choices[0].message.content, citations: d.citations ?? [], searches: 0,
    inTok: d.usage?.prompt_tokens ?? 0, outTok: d.usage?.completion_tokens ?? 0 }),
};
