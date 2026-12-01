import { buildJobs } from '../core/jobs.js';
import { report } from '../core/report.js';
import { runSync } from './sync.js';

/** run: everything right now */
export async function run(ctx) {
  const { results, errors } = await runSync(ctx, buildJobs(ctx));
  return report(ctx, results, errors);
}
