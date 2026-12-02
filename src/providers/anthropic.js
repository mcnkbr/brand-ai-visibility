import { SAFE, jsonl } from '../lib/http.js';
import { SYSTEM } from '../constants.js';
import { isSearch, maxTok } from './shared.js';

function body(q, { opts, cfg }) {
  return { model: cfg.anthropic.model, max_tokens: maxTok(opts, 'anthropic'), system: SYSTEM,
    ...(isSearch(opts, 'anthropic')
      ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: opts.maxSearches }] } : {}),
    messages: [{ role: 'user', content: q }] };
}

function parse(d) {
  const texts = d.content.filter((c) => c.type === 'text');
  const cited = texts.flatMap((c) => (c.citations ?? []).map((x) => x.url));
  const seen = d.content.filter((c) => c.type === 'web_search_tool_result')
    .flatMap((c) => (Array.isArray(c.content) ? c.content.map((x) => x.url) : []));
  return { text: texts.map((c) => c.text).join(''),
    citations: [...new Set([...cited, ...seen].filter(Boolean))],
    searches: d.usage?.server_tool_use?.web_search_requests ?? 0,
    inTok: d.usage.input_tokens, outTok: d.usage.output_tokens };
}

export const anthropic = {
  name: 'anthropic',
  keyEnv: 'ANTHROPIC_API_KEY',
  batchable: true,
  defaults: {
    modelEnv: 'ANTHROPIC_MODEL', model: 'claude-haiku-5-5',
    baseUrlEnv: 'ANTHROPIC_BASE_URL', baseUrl: 'https://api.anthropic.com',
    price: [1.0, 5.0],    // $ per 1M tokens, rough and unchecked
    searchFee: 0.01,      // $10 per 1000 searches
  },
  headers: (env) => ({ 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' }),
  syncUrl: ({ cfg }) => `${cfg.anthropic.baseUrl}/v1/messages`,
  body,
  parse,

  async submitBatch(reqs, ctx) {
    const b = await ctx.http.post(`${ctx.cfg.anthropic.baseUrl}/v1/messages/batches`, anthropic.headers(ctx.env),
      { requests: reqs.map((r) => ({ custom_id: r.cid, params: body(r.q, ctx) })) }, SAFE);
    return b.id;
  },

  async collectBatch(id, _cids, { cfg, env, http }) {
    const h = anthropic.headers(env);
    const b = await http.get(`${cfg.anthropic.baseUrl}/v1/messages/batches/${id}`, h);
    if (b.processing_status !== 'ended')
      return { status: 'pending', note: `${b.processing_status} ${JSON.stringify(b.request_counts ?? {})}` };
    const results = {};
    for (const o of jsonl(await http.get(b.results_url, h, { raw: true }))) {
      results[o.custom_id] = o.result?.type === 'succeeded'
        ? parse(o.result.message)
        : { error: o.result?.type ?? 'failed' };
    }
    return { status: 'done', results, note: 'ended' };
  },
};
