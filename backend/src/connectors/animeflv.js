import { catalogIndex, sourceCache, memo } from '../cache.js';
import { getJson } from '../http.js';

const API = 'https://animeflv.ahmedrangel.com/api';

const norm = (s) =>
  (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function index() {
  return catalogIndex.get('flv:index') || { bySlug: new Map(), byTitle: new Map(), syncedAt: 0 };
}

export async function refreshIndex(maxPages = 12) {
  const state = { bySlug: new Map(), byTitle: new Map(), syncedAt: Date.now() };
  for (let page = 1; page <= maxPages; page++) {
    let payload;
    try {
      payload = await getJson(`${API}/animes?page=${page}`, { timeout: 20000 });
    } catch {
      break;
    }
    const list = payload.data || payload.animes || payload.results || [];
    if (!list.length) break;
    for (const item of list) {
      const slug = item.slug || item.id;
      if (!slug) continue;
      const record = { slug, title: item.title || item.name || slug };
      state.bySlug.set(slug, record);
      state.byTitle.set(norm(record.title), record);
      for (const alt of item.altTitles || item.alternativeTitles || []) {
        if (alt) state.byTitle.set(norm(alt), record);
      }
    }
    if (payload.pagination?.hasNextPage === false) break;
  }
  if (state.bySlug.size) catalogIndex.set('flv:index', state);
  return { indexed: state.bySlug.size, syncedAt: state.syncedAt };
}

export async function ensureIndex() {
  if (index().bySlug.size > 200) return index();
  await refreshIndex();
  return index();
}

export async function matchTitle(titles) {
  const idx = await ensureIndex();
  for (const title of titles.filter(Boolean)) {
    const hit = idx.byTitle.get(norm(title));
    if (hit) return hit;
  }
  return null;
}

function pickServers(raw) {
  const buckets = { sub: [], lat: [] };
  const push = (entry, audio) => {
    const url = entry.url || entry.link || entry.code || entry.embed;
    if (!url || !/^https?:/.test(url)) return;
    const name = (entry.server || entry.name || entry.host || 'servidor').toString();
    buckets[audio].push({
      server: name.toLowerCase(),
      label: name,
      quality: entry.quality || entry.size || 'auto',
      url,
      audio,
    });
  };

  for (const group of ['sub', 'lat']) {
    for (const entry of raw?.[group] || raw?.[`servers_${group}`] || []) push(entry, group);
  }
  for (const entry of raw?.servers || []) {
    const tag = (entry.type || entry.lang || entry.audio || '').toString().toLowerCase();
    push(entry, tag.includes('lat') || tag.includes('esp') ? 'lat' : 'sub');
  }
  return buckets;
}

export async function getEpisodes(slug) {
  return memo(sourceCache, `flv:eps:${slug}`, async () => {
    const payload = await getJson(`${API}/anime/${encodeURIComponent(slug)}/episodes`, { timeout: 20000 });
    const list = payload.data?.episodes || payload.episodes || payload.data || [];
    return (Array.isArray(list) ? list : [])
      .map((ep) => ({
        number: Number(ep.number ?? ep.episode ?? ep.id),
        title: ep.title || `Episodio ${ep.number ?? ep.episode ?? ep.id}`,
        thumbnail: ep.thumbnail || ep.image || null,
      }))
      .filter((ep) => Number.isFinite(ep.number));
  });
}

export async function getServers(slug, episode) {
  return memo(sourceCache, `flv:srv:${slug}:${episode}`, async () => {
    const payload = await getJson(`${API}/anime/${encodeURIComponent(slug)}/episodes/${encodeURIComponent(episode)}`, { timeout: 20000 });
    const data = payload.data || payload;
    const buckets = pickServers(data);
    const subtitles = (data.subtitles || data.subs || [])
      .map((s) => ({ label: s.label || s.language || 'Español', lang: s.lang || 'es', url: s.url || s.file || s.src }))
      .filter((s) => s.url);

    return {
      episode: Number(episode),
      servers: [...buckets.lat, ...buckets.sub],
      languages: [...(buckets.lat.length ? ['es'] : []), ...(buckets.sub.length ? ['ja'] : [])],
      subtitles,
    };
  });
}
