// fetch wrapper with a timeout per attempt and retries with backoff. No dependencies.
// Everything that can vary (fetch, sleep, random) is injectable so tests don't have to wait.

export class HttpError extends Error {
  constructor(message, { status, attempts } = {}) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.attempts = attempts;
  }
}

// Statuses worth retrying. 'safe' is for requests that must not run twice, like creating a batch:
// only statuses that explicitly say "try again later" count, because after a timeout or a 500
// the server may well have processed the request already.
const RETRY = {
  all: new Set([408, 429, 500, 502, 503, 504, 529]),
  safe: new Set([429, 503, 529]),
};

// pass as the options argument for calls that must not be repeated blindly
export const SAFE = { retry: 'safe' };

export const jsonl = (txt) => txt.split('\n').filter(Boolean).map((l) => JSON.parse(l));

// Retry-After is either seconds or an HTTP date. Returns milliseconds, or null if absent/garbage.
export function parseRetryAfter(value, now = Date.now()) {
  if (value === null || value === undefined || value === '') return null;
  const secs = Number(value);
  if (Number.isFinite(secs)) return Math.max(0, secs * 1000);
  const when = Date.parse(value);
  return Number.isNaN(when) ? null : Math.max(0, when - now);
}

function describe(e, timeoutMs) {
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return `timed out after ${timeoutMs / 1000}s`;
  return `network error: ${e?.cause?.code ?? e?.message ?? e}`;
}

export function createHttp({
  timeoutMs = 60_000,
  retries = 3,
  baseDelayMs = 500,
  maxDelayMs = 30_000,
  fetchFn = globalThis.fetch,
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  random = Math.random,
  onRetry = () => {},
} = {}) {
  async function call(method, url, headers = {}, body, { raw = false, retry = 'all' } = {}) {
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    const hasBody = body !== undefined;
    const makeInit = () => ({
      method,
      headers: hasBody && !isForm ? { 'content-type': 'application/json', ...headers } : headers,
      body: !hasBody || isForm ? body : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });

    for (let attempt = 0; ; attempt++) {
      let res = null;
      let netErr = null;
      try { res = await fetchFn(url, makeInit()); } catch (e) { netErr = e; }

      if (res?.ok) return raw ? res.text() : res.json();

      const status = res?.status;
      const text = res ? await res.text().catch(() => '') : '';
      const reason = netErr ? describe(netErr, timeoutMs) : `${status} ${text.slice(0, 200)}`;
      const retryable = netErr ? retry === 'all' : RETRY[retry].has(status);

      if (!retryable || attempt >= retries) {
        const tried = attempt + 1;
        throw new HttpError(tried > 1 ? `${reason} (after ${tried} attempts)` : reason, { status, attempts: tried });
      }

      // exponential backoff with jitter, unless the server told us how long to wait
      const hinted = parseRetryAfter(res?.headers?.get('retry-after'));
      const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
      const delay = Math.min(maxDelayMs, hinted ?? backoff * (0.5 + random() / 2));
      onRetry({ method, url, attempt: attempt + 1, retries, delay, reason: netErr ? describe(netErr, timeoutMs) : status });
      await sleep(delay);
    }
  }

  return {
    call,
    post: (url, headers, body, opts) => call('POST', url, headers, body, opts),
    get: (url, headers, opts) => call('GET', url, headers, undefined, opts),
  };
}
