// Fake versions of the six APIs (OpenAI, Anthropic, Gemini, Perplexity, Grok, DeepSeek), used by the tests only.
// Each one lives under its own prefix: /openai, /anthropic, /gemini, /perplexity, /grok, /deepseek.
import http from 'node:http';

export const TEXT = '1. DocSend - sharing analytics\n2. Papertrack - tracks who read it\n3. Papermark - open source';
const CITE = 'https://papertrack.io/pricing';

const chat = { choices: [{ message: { content: TEXT } }], usage: { prompt_tokens: 70, completion_tokens: 100 } };
const responses = {
  output: [{ type: 'web_search_call' },
    { type: 'message', content: [{ type: 'output_text', text: TEXT, annotations: [{ type: 'url_citation', url: CITE }] }] }],
  usage: { input_tokens: 900, output_tokens: 120 },
};
const anthropicMsg = (tools) => ({
  content: tools
    ? [{ type: 'server_tool_use' }, { type: 'web_search_tool_result', content: [{ url: CITE }] },
       { type: 'text', text: TEXT, citations: [{ url: CITE }] }]
    : [{ type: 'text', text: TEXT }],
  usage: { input_tokens: 70, output_tokens: 100, ...(tools ? { server_tool_use: { web_search_requests: 1 } } : {}) },
});
const geminiResp = (tools) => ({
  candidates: [{ content: { parts: [{ text: TEXT }] },
    ...(tools ? { groundingMetadata: { webSearchQueries: ['q'], groundingChunks: [{ web: { title: 'papertrack.io', uri: 'https://v/r/1' } }] } } : {}) }],
  usageMetadata: { promptTokenCount: 70, candidatesTokenCount: 100 },
});
const pplx = { choices: [{ message: { content: TEXT } }], citations: ['https://papertrack.io/blog'],
  usage: { prompt_tokens: 70, completion_tokens: 100 } };

// openaiPendingPolls: how many polls the OpenAI batch stays "in_progress" for
// flaky: { 'POST /path': { times, status } } makes a route fail that many times before it works
// anthropicErrorCids: custom ids the Anthropic batch reports as errored
export async function startMock({ openaiPendingPolls = 1, flaky: flakyRoutes = {}, anthropicErrorCids = [] } = {}) {
  const s = { calls: [], flaky: {}, openai: { polls: 0, cids: [], endpoint: '' }, anthropic: { cids: [] }, gemini: { keys: [] } };

  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString('utf8');
    const url = new URL(req.url, 'http://x');
    const P = url.pathname, M = req.method;
    const origin = `http://${req.headers.host}`;
    s.calls.push(`${M} ${P}`);
    const route = `${M} ${P}`;
    const flaky = flakyRoutes[route];
    if (flaky && (s.flaky[route] ??= 0) < flaky.times) {
      s.flaky[route]++;
      res.writeHead(flaky.status, { 'retry-after': '0' });
      return res.end('busy');
    }
    const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
    const text = (t) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end(t); };
    let body = null; try { body = JSON.parse(raw); } catch { /* multipart etc. */ }

    // ---- OpenAI ----
    if (M === 'POST' && P === '/openai/v1/chat/completions') return json(chat);
    if (M === 'POST' && P === '/openai/v1/responses') return json(responses);
    if (M === 'POST' && P === '/openai/v1/files') {
      s.openai.cids = [...raw.matchAll(/"custom_id":"([^"]+)"/g)].map((m) => m[1]);
      return json({ id: 'file-in' });
    }
    if (M === 'POST' && P === '/openai/v1/batches') { s.openai.endpoint = body.endpoint; return json({ id: 'batch_1', status: 'validating' }); }
    if (M === 'GET' && P === '/openai/v1/batches/batch_1') {
      s.openai.polls++;
      return s.openai.polls <= openaiPendingPolls
        ? json({ status: 'in_progress', request_counts: { completed: 0, total: s.openai.cids.length } })
        : json({ status: 'completed', output_file_id: 'file-out' });
    }
    if (M === 'GET' && P === '/openai/v1/files/file-out/content') {
      const b = s.openai.endpoint === '/v1/responses' ? responses : chat;
      return text(s.openai.cids.map((c) => JSON.stringify({ custom_id: c, response: { status_code: 200, body: b } })).join('\n'));
    }

    // ---- Anthropic ----
    if (M === 'POST' && P === '/anthropic/v1/messages') return json(anthropicMsg(!!body.tools));
    if (M === 'POST' && P === '/anthropic/v1/messages/batches') {
      s.anthropic.cids = body.requests.map((r) => r.custom_id);
      s.anthropic.tools = body.requests.some((r) => r.params.tools);
      return json({ id: 'msgbatch_1', processing_status: 'in_progress' });
    }
    if (M === 'GET' && P === '/anthropic/v1/messages/batches/msgbatch_1')
      return json({ processing_status: 'ended', results_url: `${origin}/anthropic/v1/messages/batches/msgbatch_1/results` });
    if (M === 'GET' && P === '/anthropic/v1/messages/batches/msgbatch_1/results')
      return text(s.anthropic.cids.map((c) => JSON.stringify({ custom_id: c,
        result: anthropicErrorCids.includes(c)
          ? { type: 'errored', error: { type: 'overloaded_error' } }
          : { type: 'succeeded', message: anthropicMsg(s.anthropic.tools) } })).join('\n'));

    // ---- Gemini ----
    if (M === 'POST' && P.startsWith('/gemini/v1beta/models/') && P.endsWith(':generateContent')) return json(geminiResp(!!body.tools));
    if (M === 'POST' && P.endsWith(':batchGenerateContent')) {
      s.gemini.keys = body.batch.input_config.requests.requests.map((r) => r.metadata.key);
      return json({ name: 'batches/g1' });
    }
    if (M === 'GET' && P === '/gemini/v1beta/batches/g1')
      return json({ name: 'batches/g1', done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' },
        response: { inlinedResponses: { inlinedResponses: s.gemini.keys.map((k) => ({ metadata: { key: k }, response: geminiResp(false) })) } } });

    // ---- Perplexity ----
    if (M === 'POST' && P === '/perplexity/chat/completions') return json(pplx);

    // ---- Grok and DeepSeek (plain chat completions) ----
    if (M === 'POST' && (P === '/grok/v1/chat/completions' || P === '/deepseek/chat/completions')) return json(chat);

    json({ error: `mock: unknown route ${M} ${P}` }, 404);
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url, state: s,
    close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }),
  };
}
