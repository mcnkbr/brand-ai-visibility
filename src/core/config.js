import { PROVIDERS } from '../providers/index.js';

/**
 * Servis başına çalışma zamanı ayarı (model, fiyat, base URL). Varsayılanlar her servisin kendi
 * dosyasındaki `defaults` alanındadır; model ve base URL env ile değiştirilebilir.
 */
export function buildConfig(env = process.env) {
  return Object.fromEntries(Object.values(PROVIDERS).map(({ name, defaults }) => {
    const { modelEnv, model, baseUrlEnv, baseUrl, ...rest } = defaults;
    return [name, { ...rest, model: env[modelEnv] || model, baseUrl: (env[baseUrlEnv] || baseUrl).replace(/\/+$/, '') }];
  }));
}
