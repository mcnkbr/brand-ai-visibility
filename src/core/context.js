import { join } from 'node:path';
import { buildConfig } from './config.js';
import { makeAnalyzer } from './analyze.js';
import { createStore } from './store.js';

/** Tüm modüllerin paylaştığı bağlam. env/cwd/log enjekte edilebilir (test için). */
export function createContext(opts, { env = process.env, cwd = process.cwd(), log = console.log, table = console.table } = {}) {
  return {
    opts,
    env,
    cfg: buildConfig(env),
    store: createStore(join(cwd, '.visibility')),
    analyze: makeAnalyzer({ brand: opts.brand, aliases: opts.aliases, competitors: opts.competitors }),
    log,
    table,
  };
}
