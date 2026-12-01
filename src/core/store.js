import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isSearch, maxTok } from '../providers/index.js';

export const hash = (...parts) => createHash('sha1').update(parts.join('|')).digest('hex');

/**
 * Cache key: provider, model, token limit, question and sample number. With search off
 * the format is unchanged so old caches keep working; search gets separate keys.
 */
export function keyOf(p, q, i, { opts, cfg }) {
  return hash(p, cfg[p].model, maxTok(opts, p), q, i, ...(isSearch(opts, p) ? ['search', opts.maxSearches] : []));
}

/** Everything the tool writes goes in one folder (.visibility/): cache, pending batches, results.json */
export function createStore(dir) {
  const cacheDir = join(dir, 'cache');
  const stateFile = join(dir, 'batches.json');
  return {
    dir,
    resultsPath: join(dir, 'results.json'),
    init: () => mkdir(cacheDir, { recursive: true }),
    async read(key) {
      try { return JSON.parse(await readFile(join(cacheDir, `${key}.json`), 'utf8')); } catch { return null; }
    },
    write: (key, r) => writeFile(join(cacheDir, `${key}.json`), JSON.stringify(r)),
    async loadState() {
      try { return JSON.parse(await readFile(stateFile, 'utf8')); } catch { return []; }
    },
    saveState: (s) => writeFile(stateFile, JSON.stringify(s, null, 2)),
  };
}
