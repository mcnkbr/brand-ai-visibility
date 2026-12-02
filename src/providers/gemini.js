import { SAFE, jsonl } from '../lib/http.js';
import { SYSTEM } from '../constants.js';
import { isSearch, maxTok } from './shared.js';

function body(q, { opts }) {
  return { systemInstruction: { parts: [{ text: SYSTEM }] },
    contents: [{ role: 'user', parts: [{ text: q }] }],
    ...(isSearch(opts, 'gemini') ? { tools: [{ google_search: {} }] } : {}),
    generationConfig: { maxOutputTokens: maxTok(opts, 'gemini'), thinkingConfig: { thinkingBudget: 0 } } };
}

function parse(d) {
  const c = d.candidates?.[0];
  const gm = c?.groundingMetadata;
  return {
    text: c?.content?.parts?.map((p) => p.text ?? '').join('') ?? '',
    // web.title is usually the site's domain and uri is a redirect link, so keep both
    citations: (gm?.groundingChunks ?? []).map((g) => `${g.web?.title ?? ''} ${g.web?.uri ?? ''}`.trim()),
    searches: gm?.webSearchQueries?.length ?? 0,
    inTok: d.usageMetadata?.promptTokenCount ?? 0, outTok: d.usageMetadata?.candidatesTokenCount ?? 0 };
}

const FINAL_STATES = ['JOB_STATE_SUCCEEDED', 'JOB_STATE_FAILED', 'JOB_STATE_CANCELLED', 'JOB_STATE_EXPIRED'];

export const gemini = {
  name: 'gemini',
  keyEnv: 'GEMINI_API_KEY',
  batchable: true,
  defaults: {
    modelEnv: 'GEMINI_MODEL', model: 'gemini-2.5-flash-lite',
    baseUrlEnv: 'GEMINI_BASE_URL', baseUrl: 'https://generativelanguage.googleapis.com',
    price: [0.1, 0.4],    // $ per 1M tokens, rough
    searchFee: 0.014,     // $14 per 1000; Gemini 3.x has 5,000 free searches a month, not modelled here
  },
  headers: (env) => ({ 'x-goog-api-key': env.GEMINI_API_KEY }),
  syncUrl: ({ cfg }) => `${cfg.gemini.baseUrl}/v1beta/models/${cfg.gemini.model}:generateContent`,
  body,
  parse,

  async submitBatch(reqs, ctx) {
    const { cfg, env, http } = ctx;
    const op = await http.post(`${cfg.gemini.baseUrl}/v1beta/models/${cfg.gemini.model}:batchGenerateContent`,
      gemini.headers(env),
      { batch: { display_name: `visibility-${Date.now()}`,
        input_config: { requests: { requests: reqs.map((r) => ({
          request: body(r.q, ctx), metadata: { key: r.cid } })) } } } }, SAFE);
    return op.name; // "batches/123..."
  },

  async collectBatch(name, cids, { cfg, env, http }) {
    const h = gemini.headers(env);
    const base = cfg.gemini.baseUrl;
    const op = await http.get(`${base}/v1beta/${name}`, h);
    const st = op.metadata?.state ?? op.state;
    if (!FINAL_STATES.includes(st)) return { status: 'pending', note: st ?? 'unknown' };
    if (st !== 'JOB_STATE_SUCCEEDED') return { status: 'failed', note: st };
    // the docs are inconsistent about the result shape, so handle inline and file output
    const r = op.response ?? op.dest ?? {};
    let items = [];
    if (r.inlinedResponses) {
      items = Array.isArray(r.inlinedResponses) ? r.inlinedResponses : r.inlinedResponses.inlinedResponses ?? [];
    } else if (r.responsesFile || r.fileName) {
      const f = r.responsesFile ?? r.fileName;
      items = jsonl(await http.get(`${base}/download/v1beta/${f}:download?alt=media`, h, { raw: true }));
    }
    const results = {};
    items.forEach((it, idx) => {
      const k = it.metadata?.key ?? it.key ?? cids[idx];
      results[k] = it.response ? parse(it.response)
        : { error: JSON.stringify(it.error ?? 'failed').slice(0, 200) };
    });
    return { status: 'done', results, note: st };
  },
};
