import { chatBody, chatParse } from './shared.js';

// DeepSeek's API follows the OpenAI chat format. No web search and no batch API, so it is
// always a direct call. Prices are a rough guess, check them before relying on the cost.
export const deepseek = {
  name: 'deepseek',
  keyEnv: 'DEEPSEEK_API_KEY',
  batchable: false,
  defaults: {
    modelEnv: 'DEEPSEEK_MODEL', model: 'deepseek-chat',
    baseUrlEnv: 'DEEPSEEK_BASE_URL', baseUrl: 'https://api.deepseek.com',
    price: [0.27, 1.1],   // $ per 1M tokens (in, out), rough
  },
  headers: (env) => ({ authorization: `Bearer ${env.DEEPSEEK_API_KEY}` }),
  syncUrl: ({ cfg }) => `${cfg.deepseek.baseUrl}/chat/completions`,
  body: (q, { opts, cfg }) => chatBody(cfg.deepseek.model, opts.maxTokens, q),
  parse: chatParse,
};
