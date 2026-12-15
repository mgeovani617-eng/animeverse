import { resolveCache, memo } from '../cache.js';
import * as streamwish from './streamwish.js';
import * as filemoon from './filemoon.js';
import * as mp4upload from './mp4upload.js';
import * as okru from './okru.js';

const REGISTRY = [
  { host: /streamwish|strwish|swish/i, mod: streamwish },
  { host: /filemoon|moonfile/i, mod: filemoon },
  { host: /mp4upload/i, mod: mp4upload },
  { host: /ok\.ru|okru/i, mod: okru },
];

export async function resolve(rawUrl) {
  return memo(resolveCache, `resolve:${rawUrl}`, async () => {
    const mod = REGISTRY.find((r) => r.host.test(rawUrl))?.mod ?? null;
    const host = new URL(rawUrl).hostname.replace(/^www\./, '');
    if (!mod) return { kind: 'embed', url: rawUrl, variants: [], host };
    try {
      const result = await mod.extract(rawUrl);
      if (result?.url) {
        return {
          kind: result.kind || (result.url.includes('.m3u8') ? 'hls' : 'mp4'),
          url: result.url,
          variants: result.variants || [],
          subtitles: result.subtitles || [],
          host,
        };
      }
    } catch (err) {
      return { kind: 'embed', url: rawUrl, variants: [], host, error: err.message };
    }
    return { kind: 'embed', url: rawUrl, variants: [], host };
  });
}

export async function resolveWithFallback(servers) {
  const errors = [];
  for (const server of servers) {
    const result = await resolve(server.url);
    if (result.kind !== 'embed') return { ...result, server };
    errors.push({ server: server.label, host: result.host });
  }
  return { kind: 'embed', url: servers[0]?.url ?? null, variants: [], errors };
}
