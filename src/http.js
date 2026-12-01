// Küçük fetch sarmalayıcıları (bağımlılık yok, Node >= 20 global fetch).
export async function call(method, url, headers = {}, body, raw = false) {
  const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
  const hasBody = body !== undefined;
  const r = await fetch(url, {
    method,
    headers: hasBody && !isForm ? { 'content-type': 'application/json', ...headers } : headers,
    body: !hasBody || isForm ? body : JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  return raw ? r.text() : r.json();
}

export const post = (url, headers, body) => call('POST', url, headers, body);
export const get = (url, headers, raw = false) => call('GET', url, headers, undefined, raw);
export const jsonl = (txt) => txt.split('\n').filter(Boolean).map((l) => JSON.parse(l));
