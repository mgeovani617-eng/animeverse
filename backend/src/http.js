const UA =
  'Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36';

export class HttpError extends Error {
  constructor(status, url, body = '') {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
    this.url = url;
    this.body = body.slice(0, 400);
  }
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function request(url, opts = {}) {
  const { timeout = 15000, headers = {}, method = 'GET', body, redirect = 'follow', retries = 2 } = opts;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, {
        method,
        body,
        redirect,
        signal: ctrl.signal,
        headers: {
          'user-agent': UA,
          'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
          ...headers,
        },
      });
      if (!res.ok && res.status >= 500 && attempt < retries) {
        lastErr = new HttpError(res.status, url);
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) await sleep(300 * (attempt + 1));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export async function getText(url, opts = {}) {
  const res = await request(url, opts);
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, text);
  return text;
}

export async function getJson(url, opts = {}) {
  const res = await request(url, { ...opts, headers: { accept: 'application/json', ...(opts.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, text);
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(502, url, `JSON inválido: ${text.slice(0, 120)}`);
  }
}

export async function postJson(url, payload, opts = {}) {
  const res = await request(url, {
    ...opts,
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, url, text);
  return JSON.parse(text);
}
