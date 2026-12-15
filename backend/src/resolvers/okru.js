import { getText } from '../http.js';

export async function extract(url) {
  const id = /videoembed\/(\d+)/.exec(url)?.[1] || /\/video\/(\d+)/.exec(url)?.[1];
  if (!id) throw new Error('okru: id no encontrado');
  const html = await getText(`https://ok.ru/videoembed/${id}`, { headers: { referer: 'https://ok.ru/' } });
  const m3u8 = /["'](https?:[^"']+?\.m3u8[^"']*)["']/.exec(html);
  if (m3u8) return { kind: 'hls', url: m3u8[1].replace(/\\\//g, '/') };
  const mp4 = /["'](https?:[^"']+?\.mp4[^"']*)["']/.exec(html);
  if (mp4) return { kind: 'mp4', url: mp4[1].replace(/\\\//g, '/') };
  throw new Error('okru: sin fuente directa');
}
