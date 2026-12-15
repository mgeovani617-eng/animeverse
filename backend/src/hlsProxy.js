import { request } from './http.js';

export function toProxy(absoluteUrl, referer) {
  const payload = Buffer.from(JSON.stringify({ u: absoluteUrl, r: referer })).toString('base64url');
  return `/api/stream?p=${payload}`;
}

function rewritePlaylist(text, baseUrl, referer) {
  const absolute = (uri) => {
    try {
      return new URL(uri, baseUrl).toString();
    } catch {
      return uri;
    }
  };
  return text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return trimmed.replace(/URI="([^"]+)"/g, (_, uri) => `URI="${toProxy(absolute(uri), referer)}"`);
      }
      return toProxy(absolute(trimmed), referer);
    })
    .join('\n');
}

export async function handleStream(req, res) {
  const { p } = req.query;
  if (!p) return res.status(400).json({ error: 'falta p' });

  let target;
  try {
    target = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'payload inválido' });
  }

  const upstream = await request(target.u, {
    headers: { referer: target.r || new URL(target.u).origin, origin: new URL(target.u).origin },
    redirect: 'follow',
    timeout: 20000,
  });
  if (!upstream.ok) return res.status(upstream.status).end();

  const type = upstream.headers.get('content-type') || '';
  res.set('access-control-allow-origin', '*');
  res.set('cache-control', 'public, max-age=120');

  if (type.includes('mpegurl') || target.u.includes('.m3u8')) {
    res.type('application/vnd.apple.mpegurl');
    return res.send(rewritePlaylist(await upstream.text(), target.u, target.r));
  }

  res.type(type || 'application/octet-stream');
  return res.send(Buffer.from(await upstream.arrayBuffer()));
}
