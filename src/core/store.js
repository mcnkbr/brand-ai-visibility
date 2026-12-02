import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { writeAtomic } from '../lib/fs.js';
import { withLock } from '../lib/lock.js';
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
  const lockFile = join(dir, 'lock');
  return {
    dir,
    resultsPath: join(dir, 'results.json'),
    init: () => mkdir(cacheDir, { recursive: true }),

    // a missing or unreadable cache entry just means "not cached", we can ask again
    async read(key) {
      try { return JSON.parse(await readFile(join(cacheDir, `${key}.json`), 'utf8')); } catch { return null; }
    },
    write: (key, r) => writeAtomic(join(cacheDir, `${key}.json`), JSON.stringify(r)),

    // The batch list is different: it's the only record of jobs we've already paid for, so a
    // corrupt file must stop us instead of silently becoming "no batches" and resending everything.
    async loadState() {
      let raw;
      try {
        raw = await readFile(stateFile, 'utf8');
      } catch (e) {
        if (e.code === 'ENOENT') return [];
        throw e;
      }
      try {
        return JSON.parse(raw);
      } catch {
        throw new Error(`${stateFile} is not valid JSON. It lists your pending batches, so it was left untouched. Fix or move it, then run again.`);
      }
    },
    saveState: (s) => writeAtomic(stateFile, JSON.stringify(s, null, 2)),

    // submit and collect both rewrite the batch list, so they must not run at the same time
    withLock: (fn) => withLock(lockFile, fn),
  };
}
