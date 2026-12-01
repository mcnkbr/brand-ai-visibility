import { call, get, jsonl, post } from './http.js';
import { KEY_ENV, SYSTEM } from './config.js';

export const isSearch = (opts, p) => opts.search.has(p);
// Arama açıkken ara turlar çıktı bütçesini tükettiği için token sınırını yükselt.
export const maxTok = (opts, p) => (isSearch(opts, p) ? Math.max(opts.maxTokens, 800) : opts.maxTokens);

export function authHeaders(p, env) {
  const key = env[KEY_ENV[p]];
  switch (p) {
    case 'openai': case 'perplexity': return { authorization: `Bearer ${key}` };
    case 'gemini': return { 'x-goog-api-key': key };
    case 'anthropic': return { 'x-api-key': key, 'anthropic-version': '2023-06-01' };
    default: throw new Error(`Bilinmeyen servis: ${p}`);
  }
}

/** İstek gövdeleri (senkron ve batch ortak). Arama açıkken model AYNI kalır, araç eklenir. */
export function buildBody(p, q, { opts, cfg }) {
  const model = cfg[p].model;
  const user = { role: 'user', content: q };
  switch (p) {
    case 'openai':
      // Chat Completions'ta arama için ayrı bir "search" modeli gerekir; model değişmesin diye
      // arama açıkken Responses API kullanılır.
      return isSearch(opts, 'openai')
        ? { model, instructions: SYSTEM, input: q, max_output_tokens: maxTok(opts, p),
            tools: [{ type: 'web_search' }], max_tool_calls: opts.maxSearches }
        : { model, max_completion_tokens: maxTok(opts, p),
            messages: [{ role: 'system', content: SYSTEM }, user] };
    case 'gemini':
      return { systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: 'user', parts: [{ text: q }] }],
        ...(isSearch(opts, p) ? { tools: [{ google_search: {} }] } : {}),
        generationConfig: { maxOutputTokens: maxTok(opts, p), thinkingConfig: { thinkingBudget: 0 } } };
    case 'anthropic':
      return { model, max_tokens: maxTok(opts, p), system: SYSTEM,
        ...(isSearch(opts, p) ? { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: opts.maxSearches }] } : {}),
        messages: [user] };
    case 'perplexity':
      return { model, max_tokens: opts.maxTokens, messages: [{ role: 'system', content: SYSTEM }, user] };
    default: throw new Error(`Bilinmeyen servis: ${p}`);
  }
}

/** Cevap ayrıştırıcıları -> { text, citations, searches, inTok, outTok } */
export const PARSE = {
  openai: (d) => {
    if (d.output) { // Responses API (arama açık)
      const msgs = d.output.filter((o) => o.type === 'message').flatMap((o) => o.content ?? []);
      return {
        text: msgs.filter((c) => c.type === 'output_text').map((c) => c.text).join(''),
        citations: [...new Set(msgs.flatMap((c) => (c.annotations ?? []).map((x) => x.url).filter(Boolean)))],
        searches: d.output.filter((o) => o.type === 'web_search_call').length,
        inTok: d.usage?.input_tokens ?? 0, outTok: d.usage?.output_tokens ?? 0 };
    }
    return { text: d.choices[0].message.content, citations: [], searches: 0,
      inTok: d.usage.prompt_tokens, outTok: d.usage.completion_tokens };
  },
  gemini: (d) => {
    const c = d.candidates?.[0];
    const gm = c?.groundingMetadata;
    return {
      text: c?.content?.parts?.map((p) => p.text ?? '').join('') ?? '',
      // web.title çoğunlukla site alan adı, uri ise yönlendirme linki: ikisini birlikte sakla
      citations: (gm?.groundingChunks ?? []).map((g) => `${g.web?.title ?? ''} ${g.web?.uri ?? ''}`.trim()),
      searches: gm?.webSearchQueries?.length ?? 0,
      inTok: d.usageMetadata?.promptTokenCount ?? 0, outTok: d.usageMetadata?.candidatesTokenCount ?? 0 };
  },
  anthropic: (d) => {
    const texts = d.content.filter((c) => c.type === 'text');
    const cited = texts.flatMap((c) => (c.citations ?? []).map((x) => x.url));
    const seen = d.content.filter((c) => c.type === 'web_search_tool_result')
      .flatMap((c) => (Array.isArray(c.content) ? c.content.map((x) => x.url) : []));
    return { text: texts.map((c) => c.text).join(''),
      citations: [...new Set([...cited, ...seen].filter(Boolean))],
      searches: d.usage?.server_tool_use?.web_search_requests ?? 0,
      inTok: d.usage.input_tokens, outTok: d.usage.output_tokens };
  },
  perplexity: (d) => ({ text: d.choices[0].message.content, citations: d.citations ?? [], searches: 0,
    inTok: d.usage?.prompt_tokens ?? 0, outTok: d.usage?.completion_tokens ?? 0 }),
};

function syncUrl(p, { opts, cfg }) {
  const base = cfg[p].baseUrl;
  switch (p) {
    case 'openai': return `${base}${isSearch(opts, 'openai') ? '/v1/responses' : '/v1/chat/completions'}`;
    case 'gemini': return `${base}/v1beta/models/${cfg.gemini.model}:generateContent`;
    case 'anthropic': return `${base}/v1/messages`;
    case 'perplexity': return `${base}/chat/completions`;
    default: throw new Error(`Bilinmeyen servis: ${p}`);
  }
}

export async function syncCall(p, q, ctx) {
  return PARSE[p](await post(syncUrl(p, ctx), authHeaders(p, ctx.env), buildBody(p, q, ctx)));
}

/** Batch gönderme. reqs = [{ cid, q }] -> batch id */
export async function submitBatch(p, reqs, ctx) {
  const { opts, cfg, env } = ctx;
  const h = authHeaders(p, env);
  const base = cfg[p].baseUrl;
  switch (p) {
    case 'openai': {
      const ep = isSearch(opts, 'openai') ? '/v1/responses' : '/v1/chat/completions';
      const lines = reqs.map((r) => JSON.stringify({ custom_id: r.cid, method: 'POST', url: ep,
        body: buildBody('openai', r.q, ctx) })).join('\n');
      const form = new FormData();
      form.append('purpose', 'batch');
      form.append('file', new Blob([lines], { type: 'application/jsonl' }), 'batch.jsonl');
      const f = await call('POST', `${base}/v1/files`, h, form);
      const b = await post(`${base}/v1/batches`, h,
        { input_file_id: f.id, endpoint: ep, completion_window: '24h' });
      return b.id;
    }
    case 'anthropic': {
      const b = await post(`${base}/v1/messages/batches`, h,
        { requests: reqs.map((r) => ({ custom_id: r.cid, params: buildBody('anthropic', r.q, ctx) })) });
      return b.id;
    }
    case 'gemini': {
      const op = await post(`${base}/v1beta/models/${cfg.gemini.model}:batchGenerateContent`, h,
        { batch: { display_name: `visibility-${Date.now()}`,
          input_config: { requests: { requests: reqs.map((r) => ({
            request: buildBody('gemini', r.q, ctx), metadata: { key: r.cid } })) } } } });
      return op.name; // "batches/123..."
    }
    default: throw new Error(`${p} için batch desteklenmiyor`);
  }
}

/** Batch toplama -> { status: 'pending'|'done'|'failed', results: {cid: parsed|{error}}, note } */
export async function collectBatch(p, id, cids, ctx) {
  const { cfg, env } = ctx;
  const h = authHeaders(p, env);
  const base = cfg[p].baseUrl;
  switch (p) {
    case 'openai': {
      const b = await get(`${base}/v1/batches/${id}`, h);
      if (['validating', 'in_progress', 'finalizing', 'cancelling'].includes(b.status))
        return { status: 'pending', note: `${b.status} ${b.request_counts?.completed ?? 0}/${b.request_counts?.total ?? '?'}` };
      if (!b.output_file_id && !b.error_file_id) return { status: 'failed', note: b.status };
      const results = {};
      for (const fid of [b.output_file_id, b.error_file_id].filter(Boolean)) {
        for (const o of jsonl(await get(`${base}/v1/files/${fid}/content`, h, true))) {
          results[o.custom_id] = o.response?.status_code === 200
            ? PARSE.openai(o.response.body)
            : { error: JSON.stringify(o.error ?? o.response?.body?.error ?? 'failed').slice(0, 200) };
        }
      }
      return { status: 'done', results, note: b.status };
    }
    case 'anthropic': {
      const b = await get(`${base}/v1/messages/batches/${id}`, h);
      if (b.processing_status !== 'ended')
        return { status: 'pending', note: `${b.processing_status} ${JSON.stringify(b.request_counts ?? {})}` };
      const results = {};
      for (const o of jsonl(await get(b.results_url, h, true))) {
        results[o.custom_id] = o.result?.type === 'succeeded'
          ? PARSE.anthropic(o.result.message)
          : { error: o.result?.type ?? 'failed' };
      }
      return { status: 'done', results, note: 'ended' };
    }
    case 'gemini': {
      const op = await get(`${base}/v1beta/${id}`, h);
      const st = op.metadata?.state ?? op.state;
      const FINAL = ['JOB_STATE_SUCCEEDED', 'JOB_STATE_FAILED', 'JOB_STATE_CANCELLED', 'JOB_STATE_EXPIRED'];
      if (!FINAL.includes(st)) return { status: 'pending', note: st ?? 'bilinmiyor' };
      if (st !== 'JOB_STATE_SUCCEEDED') return { status: 'failed', note: st };
      // Sonuç şeması dokümanda tutarsız: hem inline hem dosya çıktısını destekle
      const r = op.response ?? op.dest ?? {};
      let items = [];
      if (r.inlinedResponses) {
        items = Array.isArray(r.inlinedResponses) ? r.inlinedResponses : r.inlinedResponses.inlinedResponses ?? [];
      } else if (r.responsesFile || r.fileName) {
        const f = r.responsesFile ?? r.fileName;
        items = jsonl(await get(`${base}/download/v1beta/${f}:download?alt=media`, h, true));
      }
      const results = {};
      items.forEach((it, idx) => {
        const k = it.metadata?.key ?? it.key ?? cids[idx];
        results[k] = it.response ? PARSE.gemini(it.response)
          : { error: JSON.stringify(it.error ?? 'failed').slice(0, 200) };
      });
      return { status: 'done', results, note: st };
    }
    default: throw new Error(`${p} için batch desteklenmiyor`);
  }
}
