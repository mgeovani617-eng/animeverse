const PACKER_RE = /eval\(function\(p,a,c,k,e,[a-z]\)\{[\s\S]*?\}\('([\s\S]*?)',(\d+),(\d+),'([\s\S]*?)'\.split\('\|'\)/;

export function unpack(html) {
  const m = PACKER_RE.exec(html);
  if (!m) return null;
  const payload = m[1].replace(/\\'/g, "'").replace(/\\\\/g, '\\');
  const base = parseInt(m[2], 10);
  const count = parseInt(m[3], 10);
  const dict = m[4].split('|');

  const encode = (n, b) =>
    n < b
      ? (n % b > 35 ? String.fromCharCode((n % b) + 29) : (n % b).toString(36))
      : encode(Math.floor(n / b), b) + (n % b > 35 ? String.fromCharCode((n % b) + 29) : (n % b).toString(36));

  const map = new Map();
  for (let i = count - 1; i >= 0; i--) if (dict[i]) map.set(encode(i, base), dict[i]);
  return payload.replace(/\b\w+\b/g, (token) => map.get(token) ?? token);
}

export function findPlaylist(code) {
  if (!code) return null;
  const sources = /sources\s*:\s*\[([\s\S]*?)\]/.exec(code);
  const scope = sources ? sources[1] : code;
  const hls = /["'](https?:[^"']+?\.m3u8[^"']*)["']/i.exec(scope);
  if (hls) return hls[1].replace(/\\\//g, '/');
  const mp4 = /["'](https?:[^"']+?\.mp4[^"']*)["']/i.exec(scope);
  return mp4 ? mp4[1].replace(/\\\//g, '/') : null;
}

export function findVariants(code) {
  if (!code) return [];
  const out = [];
  const re = /RESOLUTION=(\d+x\d+)[^\n]*\n([^\n]+\.m3u8[^\n]*)/g;
  let m;
  while ((m = re.exec(code))) out.push({ label: `${m[1].split('x')[1]}p`, url: m[2].trim() });
  return out;
}
