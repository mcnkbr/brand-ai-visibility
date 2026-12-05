// To add a provider, write src/providers/<name>.js and list it in PROVIDERS below.
// The interface is described in docs/architecture.md.
import { openai } from './openai.js';
import { gemini } from './gemini.js';
import { anthropic } from './anthropic.js';
import { perplexity } from './perplexity.js';
import { grok } from './grok.js';
import { deepseek } from './deepseek.js';

export { isSearch, maxTok } from './shared.js';

export const PROVIDERS = { openai, gemini, anthropic, perplexity, grok, deepseek };
export const PROVIDER_NAMES = Object.keys(PROVIDERS);
export const BATCHABLE = PROVIDER_NAMES.filter((n) => PROVIDERS[n].batchable);
export const KEY_ENV = Object.fromEntries(PROVIDER_NAMES.map((n) => [n, PROVIDERS[n].keyEnv]));
export const PARSE = Object.fromEntries(PROVIDER_NAMES.map((n) => [n, PROVIDERS[n].parse]));

export function getProvider(name) {
  const p = PROVIDERS[name];
  if (!p) throw new Error(`Unknown provider: ${name}`);
  return p;
}

export const buildBody = (p, q, ctx) => getProvider(p).body(q, ctx);

// single request, returns { text, citations, searches, inTok, outTok }
export async function syncCall(p, q, ctx) {
  const a = getProvider(p);
  return a.parse(await ctx.http.post(a.syncUrl(ctx), a.headers(ctx.env), a.body(q, ctx)));
}

function batchProvider(p) {
  const a = getProvider(p);
  if (!a.batchable) throw new Error(`${p} has no batch support`);
  return a;
}

// reqs is [{ cid, q }], returns the batch id
export const submitBatch = (p, reqs, ctx) => batchProvider(p).submitBatch(reqs, ctx);

// returns { status: 'pending' | 'done' | 'failed', results: { cid: parsed | { error } }, note }
export const collectBatch = (p, id, cids, ctx) => batchProvider(p).collectBatch(id, cids, ctx);
