import test from 'node:test';
import assert from 'node:assert/strict';
import { PARSE, buildBody, maxTok } from '../../src/providers/index.js';
import { buildConfig } from '../../src/core/config.js';
import { parseOptions } from '../../src/cli/options.js';

const cfg = buildConfig({});
const mk = (...extra) => ({ opts: parseOptions(['--brand', 'x', ...extra]), cfg });

test('openai: chat completion response', () => {
  const r = PARSE.openai({ choices: [{ message: { content: 'hi' } }], usage: { prompt_tokens: 5, completion_tokens: 7 } });
  assert.deepEqual(r, { text: 'hi', citations: [], searches: 0, inTok: 5, outTok: 7 });
});

test('openai: Responses API gives text, citations and search count', () => {
  const r = PARSE.openai({
    output: [
      { type: 'web_search_call' },
      { type: 'web_search_call' },
      { type: 'message', content: [{ type: 'output_text', text: 'ok', annotations: [{ url: 'https://a.com' }, { url: 'https://a.com' }] }] },
    ],
    usage: { input_tokens: 900, output_tokens: 120 },
  });
  assert.equal(r.text, 'ok');
  assert.deepEqual(r.citations, ['https://a.com']);
  assert.equal(r.searches, 2);
  assert.equal(r.inTok, 900);
});

test('anthropic: citations from text blocks and search results, plus search count', () => {
  const r = PARSE.anthropic({
    content: [
      { type: 'server_tool_use' },
      { type: 'web_search_tool_result', content: [{ url: 'https://a.com' }, { url: 'https://b.com' }] },
      { type: 'text', text: '1. X', citations: [{ url: 'https://b.com' }] },
    ],
    usage: { input_tokens: 5000, output_tokens: 200, server_tool_use: { web_search_requests: 2 } },
  });
  assert.equal(r.text, '1. X');
  assert.deepEqual(r.citations.sort(), ['https://a.com', 'https://b.com']);
  assert.equal(r.searches, 2);
});

test('gemini: grounding sources and search count', () => {
  const r = PARSE.gemini({
    candidates: [{
      content: { parts: [{ text: 'a' }, { text: 'b' }] },
      groundingMetadata: { webSearchQueries: ['q1', 'q2'], groundingChunks: [{ web: { title: 'x.io', uri: 'https://v/1' } }] },
    }],
    usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 90 },
  });
  assert.equal(r.text, 'ab');
  assert.equal(r.searches, 2);
  assert.match(r.citations[0], /x\.io/);
});

test('perplexity: reads the citations field', () => {
  const r = PARSE.perplexity({ choices: [{ message: { content: 'p' } }], citations: ['https://c.com'], usage: {} });
  assert.deepEqual(r.citations, ['https://c.com']);
});

test('grok and deepseek: plain chat format in and out, no tools even with search on', () => {
  const ctx = mk('--search', 'grok,deepseek');
  for (const p of ['grok', 'deepseek']) {
    const b = buildBody(p, 'q', ctx);
    assert.equal(b.model, cfg[p].model);
    assert.equal(b.tools, undefined);
    assert.equal(b.messages.at(-1).content, 'q');
    assert.deepEqual(PARSE[p]({ choices: [{ message: { content: 'x' } }], usage: { prompt_tokens: 3, completion_tokens: 4 } }),
      { text: 'x', citations: [], searches: 0, inTok: 3, outTok: 4 });
  }
});

test('with search off there are no tools and OpenAI uses the chat format', () => {
  const ctx = mk();
  assert.ok(buildBody('openai', 'q', ctx).messages);
  assert.equal(buildBody('anthropic', 'q', ctx).tools, undefined);
  assert.equal(buildBody('gemini', 'q', ctx).tools, undefined);
  assert.equal(maxTok(ctx.opts, 'openai'), 350);
});

test('with search on the model stays the same, tools are added and the token cap goes up', () => {
  const ctx = mk('--search', 'all', '--maxSearches', '3');
  const o = buildBody('openai', 'q', ctx);
  assert.equal(o.model, cfg.openai.model);
  assert.deepEqual(o.tools, [{ type: 'web_search' }]);
  assert.equal(o.max_tool_calls, 3);
  assert.equal(buildBody('anthropic', 'q', ctx).tools[0].max_uses, 3);
  assert.deepEqual(buildBody('gemini', 'q', ctx).tools, [{ google_search: {} }]);
  assert.equal(maxTok(ctx.opts, 'openai'), 800);
});
