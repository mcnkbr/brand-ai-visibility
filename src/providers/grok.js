import { chatBody, chatParse } from './shared.js';

// xAI's API follows the OpenAI chat format. No web search and no batch discount here, so it
// is always a direct call. The model and prices are best guesses, check them before relying on the cost.
export const grok = {
  name: 'grok',
  keyEnv: 'XAI_API_KEY',
  batchable: false,
  defaults: {
    modelEnv: 'GROK_MODEL', model: 'grok-3-mini',
    baseUrlEnv: 'GROK_BASE_URL', baseUrl: 'https://api.x.ai',
    price: [0.3, 0.5],    // $ per 1M tokens (in, out), rough
  },
  headers: (env) => ({ authorization: `Bearer ${env.XAI_API_KEY}` }),
  syncUrl: ({ cfg }) => `${cfg.grok.baseUrl}/v1/chat/completions`,
  body: (q, { opts, cfg }) => chatBody(cfg.grok.model, opts.maxTokens, q),
  parse: chatParse,
};
