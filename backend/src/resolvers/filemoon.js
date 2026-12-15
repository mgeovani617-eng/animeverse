import { getText } from '../http.js';
import { unpack, findPlaylist } from './packer.js';

export async function extract(url) {
  const html = await getText(url, { headers: { referer: 'https://animeflv.net/' } });
  const decoded = unpack(html) || html;
  const direct = findPlaylist(decoded);
  if (direct) return { kind: 'hls', url: direct };

  const b64 = /(?:const|let|var)\s+\w+\s*=\s*["']([A-Za-z0-9+/=]{40,})["']/.exec(decoded);
  if (b64) {
    const decodedUrl = Buffer.from(b64[1], 'base64').toString('utf8');
    if (/^https?:\/\//.test(decodedUrl)) {
      return { kind: decodedUrl.includes('.m3u8') ? 'hls' : 'mp4', url: decodedUrl };
    }
  }
  throw new Error('filemoon: sin fuente');
}
