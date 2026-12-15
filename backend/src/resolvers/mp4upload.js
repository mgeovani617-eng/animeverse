import { getText } from '../http.js';

export async function extract(url) {
  const html = await getText(url, { headers: { referer: 'https://animeflv.net/' } });
  const m = /player\.src\(\s*["']([^"']+)["']/.exec(html) || /src\s*:\s*["'](https?:[^"']+\.mp4[^"']*)["']/.exec(html);
  if (!m) throw new Error('mp4upload: sin fuente');
  return { kind: 'mp4', url: m[1].replace(/\\\//g, '/') };
}
