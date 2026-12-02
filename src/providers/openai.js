import { SAFE, jsonl } from '../lib/http.js';
import { SYSTEM } from '../constants.js';
import { isSearch, maxTok } from './shared.js';

// Chat Completions needs a dedicated "search" model for web search. The Responses API
// takes a web_search tool instead, so the model stays the same.
const endpoint = (opts) => (isSearch(opts, 'openai') ? '/v1/responses' : '/v1/chat/completions');

function body(q, { opts, cfg }) {
  const model = cfg.openai.model;
  return isSearch(opts, 'openai')
    ? { model, instructions: SYSTEM, input: q, max_output_tokens: maxTok(opts, 'openai'),
        tools: [{ type: 'web_search' }], max_tool_calls: opts.maxSearches }
    : { model, max_completion_tokens: maxTok(opts, 'openai'),
        messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: q }] };
}

function parse(d) {
  if (d.output) { // Responses API shape (search on)
    const msgs = d.output.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
    return {
      text: msgs.filter((c) => c.type === 'output_text').map((c) => c.text).join(''),
      citations: [...new Set(msgs.flatMap((c) => (c.annotations ?? []).map((x) => x.url).filter(Boolean)))],
      searches: d.output.filter((o) => o.type === 'web_search_call').length,
      inTok: d.usage?.input_tokens ?? 0, outTok: d.usage?.output_tokens ?? 0 };
  }
  return { text: d.choices[0].message.content, citations: [], searches: 0,
    inTok: d.usage.prompt_tokens, outTok: d.usage.completion_tokens };
}

export const openai = {
  name: 'openai',
  keyEnv: 'OPENAI_API_KEY',
  batchable: true,
  defaults: {
    modelEnv: 'OPENAI_MODEL', model: 'gpt-4o-mini',
    baseUrlEnv: 'OPENAI_BASE_URL', baseUrl: 'https://api.openai.com',
    price: [0.15, 0.6],   // $ per 1M tokens (in, out), rough
    searchFee: 0.01,      // $ per search; sources disagree, anywhere from $10 to $30 per 1k
    extraIn: 8000,        // mini models bill a fixed ~8k input tokens per search
  },
  headers: (env) => ({ authorization: `Bearer ${env.OPENAI_API_KEY}` }),
  syncUrl: ({ opts, cfg }) => `${cfg.openai.baseUrl}${endpoint(opts)}`,
  body,
  parse,

  async submitBatch(reqs, ctx) {
    const { opts, cfg, env, http } = ctx;
    const h = openai.headers(env);
    const base = cfg.openai.baseUrl;
    const ep = endpoint(opts);
    const lines = reqs.map((r) => JSON.stringify({ custom_id: r.cid, method: 'POST', url: ep,
      body: body(r.q, ctx) })).join('\n');
    const form = new FormData();
    form.append('purpose', 'batch');
    form.append('file', new Blob([lines], { type: 'application/jsonl' }), 'batch.jsonl');
    const f = await http.call('POST', `${base}/v1/files`, h, form, SAFE);
    const b = await http.post(`${base}/v1/batches`, h, { input_file_id: f.id, endpoint: ep, completion_window: '24h' }, SAFE);
    return b.id;
  },

  async collectBatch(id, _cids, { cfg, env, http }) {
    const h = openai.headers(env);
    const base = cfg.openai.baseUrl;
    const b = await http.get(`${base}/v1/batches/${id}`, h);
    if (['validating', 'in_progress', 'finalizing', 'cancelling'].includes(b.status))
      return { status: 'pending', note: `${b.status} ${b.request_counts?.completed ?? 0}/${b.request_counts?.total ?? '?'}` };
    if (!b.output_file_id && !b.error_file_id) return { status: 'failed', note: b.status };
    const results = {};
    for (const fid of [b.output_file_id, b.error_file_id].filter(Boolean)) {
      for (const o of jsonl(await http.get(`${base}/v1/files/${fid}/content`, h, { raw: true }))) {
        results[o.custom_id] = o.response?.status_code === 200
          ? parse(o.response.body)
          : { error: JSON.stringify(o.error ?? o.response?.body?.error ?? 'failed').slice(0, 200) };
      }
    }
    return { status: 'done', results, note: b.status };
  },
};
