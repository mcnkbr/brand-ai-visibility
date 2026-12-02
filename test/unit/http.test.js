import test from 'node:test';
import assert from 'node:assert/strict';
import { HttpError, SAFE, createHttp, parseRetryAfter } from '../../src/lib/http.js';

// a Response body can only be read once, so build a fresh one for every call
const reply = (status, body = '{}', headers = {}) => () => new Response(body, { status, headers });

// builds a client whose fetch plays back the given responses (or throws the given errors)
function client(script, extra = {}) {
  const calls = [];
  const sleeps = [];
  const retries = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    const next = script[Math.min(calls.length - 1, script.length - 1)];
    if (next instanceof Error) throw next;
    return typeof next === 'function' ? next() : next;
  };
  const http = createHttp({
    fetchFn, sleep: async (ms) => { sleeps.push(ms); }, random: () => 1,
    onRetry: (r) => retries.push(r), baseDelayMs: 100, maxDelayMs: 500, ...extra,
  });
  return { http, calls, sleeps, retries };
}
const netError = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNRESET' } });
const timeoutError = () => Object.assign(new Error('The operation timed out'), { name: 'TimeoutError' });

test('returns parsed JSON on success without retrying', async () => {
  const { http, calls } = client([reply(200, '{"a":1}')]);
  assert.deepEqual(await http.post('http://x/', {}, { q: 1 }), { a: 1 });
  assert.equal(calls.length, 1);
});

test('429 waits for Retry-After, then succeeds', async () => {
  const { http, sleeps, retries } = client([reply(429, 'slow down', { 'retry-after': '2' }), reply(200, '{"ok":true}')], { maxDelayMs: 5000 });
  assert.deepEqual(await http.post('http://x/', {}, {}), { ok: true });
  assert.deepEqual(sleeps, [2000]);
  assert.equal(retries[0].reason, 429);
  assert.equal(retries[0].attempt, 1);
});

test('gives up after the retry budget and reports how many attempts it made', async () => {
  const { http, calls } = client([reply(503, 'down')], { retries: 3 });
  await assert.rejects(http.post('http://x/', {}, {}), (e) => {
    assert.ok(e instanceof HttpError);
    assert.equal(e.status, 503);
    assert.equal(e.attempts, 4);
    assert.match(e.message, /503 down \(after 4 attempts\)/);
    return true;
  });
  assert.equal(calls.length, 4);
});

test('client errors are not retried', async () => {
  for (const status of [400, 401, 403, 404]) {
    const { http, calls } = client([reply(status, 'nope')]);
    await assert.rejects(http.post('http://x/', {}, {}), new RegExp(`${status} nope`));
    assert.equal(calls.length, 1, String(status));
  }
});

test('network errors are retried', async () => {
  const { http, calls } = client([netError(), reply(200, '{"ok":1}')]);
  assert.deepEqual(await http.get('http://x/', {}), { ok: 1 });
  assert.equal(calls.length, 2);
});

test('a timeout is reported as one and is retried', async () => {
  const { http, retries } = client([timeoutError(), reply(200, '{}')], { timeoutMs: 2000 });
  await http.get('http://x/', {});
  assert.equal(retries[0].reason, 'timed out after 2s');

  const failing = client([timeoutError()], { retries: 1, timeoutMs: 2000 });
  await assert.rejects(failing.http.get('http://x/', {}), /timed out after 2s \(after 2 attempts\)/);
});

test('the timeout really aborts a request that never answers', async () => {
  const hang = (_url, init) => new Promise((_, reject) => {
    init.signal.addEventListener('abort', () => reject(init.signal.reason));
  });
  const http = createHttp({ fetchFn: hang, timeoutMs: 20, retries: 0 });
  const keepAlive = setTimeout(() => {}, 2000); // AbortSignal.timeout doesn't keep the loop running by itself
  try {
    await assert.rejects(http.get('http://x/', {}), /timed out after 0.02s/);
  } finally {
    clearTimeout(keepAlive);
  }
});

test('safe mode only retries "try again later" statuses', async () => {
  // a timeout or a 500 may have created the batch already, so these must not be repeated
  for (const first of [netError(), timeoutError(), reply(500, 'oops'), reply(502, 'oops')]) {
    const { http, calls } = client([first, reply(200, '{}')]);
    await assert.rejects(http.post('http://x/', {}, {}, SAFE));
    assert.equal(calls.length, 1);
  }
  for (const status of [429, 503, 529]) {
    const { http, calls } = client([reply(status, 'later'), reply(200, '{"ok":1}')]);
    assert.deepEqual(await http.post('http://x/', {}, {}, SAFE), { ok: 1 });
    assert.equal(calls.length, 2, String(status));
  }
});

test('backoff doubles and is capped', async () => {
  const { http, sleeps } = client([reply(503)], { retries: 5 });
  await assert.rejects(http.get('http://x/', {}));
  assert.deepEqual(sleeps, [100, 200, 400, 500, 500]);
});

test('jitter can shorten the wait by up to half', async () => {
  const { http, sleeps } = client([reply(503)], { retries: 2, random: () => 0 });
  await assert.rejects(http.get('http://x/', {}));
  assert.deepEqual(sleeps, [50, 100]);
});

test('Retry-After is capped at maxDelayMs', async () => {
  const { http, sleeps } = client([reply(429, '', { 'retry-after': '3600' }), reply(200, '{}')]);
  await http.get('http://x/', {});
  assert.deepEqual(sleeps, [500]);
});

test('retries: 0 turns retrying off', async () => {
  const { http, calls } = client([reply(503, 'down')], { retries: 0 });
  await assert.rejects(http.get('http://x/', {}), /503 down$/);
  assert.equal(calls.length, 1);
});

test('raw mode returns text, JSON bodies are sent with a content-type', async () => {
  const { http, calls } = client([reply(200, 'line1\nline2')]);
  assert.equal(await http.get('http://x/', { a: 'b' }, { raw: true }), 'line1\nline2');
  const post = client([reply(200, '{}')]);
  await post.http.post('http://x/', { a: 'b' }, { q: 1 });
  assert.equal(post.calls[0].init.headers['content-type'], 'application/json');
  assert.equal(post.calls[0].init.body, '{"q":1}');
  assert.equal(calls[0].init.body, undefined);
});

test('parseRetryAfter handles seconds, dates and junk', () => {
  assert.equal(parseRetryAfter('3'), 3000);
  assert.equal(parseRetryAfter('0'), 0);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter('soon'), null);
  const now = Date.parse('2026-12-01T10:00:00Z');
  assert.equal(parseRetryAfter('Tue, 01 Dec 2026 10:00:05 GMT', now), 5000);
  assert.equal(parseRetryAfter('Tue, 01 Dec 2026 09:00:00 GMT', now), 0);
});
