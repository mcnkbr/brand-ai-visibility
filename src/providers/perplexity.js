import { SYSTEM } from '../constants.js';

// Always searches. Its batch API lives on the separate Agent API and has no discount,
// so we don't batch it.
export const perplexity = {
  name: 'perplexity',
  keyEnv: 'PERPLEXITY_API_KEY',
  batchable: false,
  defaults: {
    modelEnv: 'PERPLEXITY_MODEL', model: 'sonar',
    baseUrlEnv: 'PERPLEXITY_BASE_URL', baseUrl: 'https://api.perplexity.ai',
    price: [1.0, 1.0],    // $ per 1M tokens, rough
    perRequest: 0.005,    // flat fee per request, a guess
  },
  headers: (env) => ({ authorization: `Bearer ${env.PERPLEXITY_API_KEY}` }),
  syncUrl: ({ cfg }) => `${cfg.perplexity.baseUrl}/chat/completions`,
  body: (q, { opts, cfg }) => ({ model: cfg.perplexity.model, max_tokens: opts.maxTokens,
    messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: q }] }),
  parse: (d) => ({ text: d.choices[0].message.content, citations: d.citations ?? [], searches: 0,
    inTok: d.usage?.prompt_tokens ?? 0, outTok: d.usage?.completion_tokens ?? 0 }),
};
