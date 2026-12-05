import { join } from 'node:path';
import { createHttp } from '../lib/http.js';
import { buildConfig } from './config.js';
import { makeAnalyzer } from './analyze.js';
import { createStore } from './store.js';

/**
 * Shared context passed around instead of globals. env, cwd, log and the http pieces
 * (fetch, sleep...) can be injected for tests.
 */
export function createContext(opts, {
  env = process.env,
  cwd = process.cwd(),
  log = console.log,
  out = console.log,
  warn = console.warn,
  table = console.table,
  httpDeps = {},
} = {}) {
  const http = createHttp({
    timeoutMs: (opts.timeout ?? 60) * 1000,
    retries: opts.retries ?? 3,
    onRetry: (r) => warn(`retrying ${r.method} ${new URL(r.url).host} in ${(r.delay / 1000).toFixed(1)}s (${r.reason}, attempt ${r.attempt}/${r.retries})`),
    ...httpDeps,
  });
  return {
    opts,
    env,
    http,
    cfg: buildConfig(env),
    store: createStore(join(cwd, '.visibility')),
    analyze: makeAnalyzer({ brand: opts.brand, aliases: opts.aliases, competitors: opts.competitors, matchCase: opts.matchCase }),
    log,
    out,
    warn,
    table,
  };
}
