import { getText } from '../http.js';
import { unpack, findPlaylist, findVariants } from './packer.js';

export async function extract(url) {
  const html = await getText(url, { headers: { referer: 'https://animeflv.net/', accept: 'text/html' } });
  const decoded = unpack(html) || html;
  const playlist = findPlaylist(decoded);
  if (!playlist) throw new Error('streamwish: sin playlist');
  return { kind: 'hls', url: playlist, variants: findVariants(decoded) };
}
