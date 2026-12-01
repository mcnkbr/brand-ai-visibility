import { PROVIDERS } from '../providers/index.js';

/**
 * Per-provider settings (model, prices, base URL). The defaults live in each provider's own
 * `defaults`; model and base URL can be overridden through env vars.
 */
export function buildConfig(env = process.env) {
  return Object.fromEntries(Object.values(PROVIDERS).map(({ name, defaults }) => {
    const { modelEnv, model, baseUrlEnv, baseUrl, ...rest } = defaults;
    return [name, { ...rest, model: env[modelEnv] || model, baseUrl: (env[baseUrlEnv] || baseUrl).replace(/\/+$/, '') }];
  }));
}
