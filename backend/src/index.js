import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { getAnime, listMedia, recommendationsFor, searchMedia, jikanSearch } from './metadata.js';
import { getEpisodes, getServers, matchTitle, refreshIndex } from './connectors/animeflv.js';
import { resolve, resolveWithFallback } from './resolvers/index.js';
import { handleStream } from './hlsProxy.js';
import { startJobs } from './jobs.js';

const app = express();
const PORT = process.env.PORT || 8080;

app.use(cors());
app.use(compression());
app.disable('x-powered-by');

const wrap = (fn) => (req, res) => {
  Promise.resolve(fn(req, res)).catch((err) => res.status(err.status || 500).json({ error: err.message }));
};

async function enrich(items) {
  const out = [];
  for (const item of items) {
    const hit = await matchTitle([item.title, item.englishTitle, item.nativeTitle]);
    out.push({
      ...item,
      stream: hit ? { slug: hit.slug, available: true, languages: ['es', 'ja'] } : { slug: null, available: false, languages: [] },
    });
  }
  return out;
}

app.get('/api/health', (_req, res) => res.json({ ok: true, uptime: process.uptime() }));

for (const [path, sort, status] of [
  ['trending', ['TRENDING_DESC'], undefined],
  ['airing', ['POPULARITY_DESC'], ['RELEASING']],
  ['popular', ['POPULARITY_DESC'], undefined],
  ['top', ['SCORE_DESC'], undefined],
]) {
  app.get(`/api/catalog/${path}`, wrap(async (req, res) => {
    const data = await listMedia({ sort, status, page: Number(req.query.page) || 1 });
    res.json({ ...data, items: await enrich(data.items) });
  }));
}

app.get('/api/anime/:id', wrap(async (req, res) => {
  const anime = await getAnime(req.params.id);
  if (!anime) return res.status(404).json({ error: 'no encontrado' });
  const hit = await matchTitle([anime.title, anime.englishTitle, anime.nativeTitle]);
  let episodes = [];
  if (hit) {
    try {
      episodes = await getEpisodes(hit.slug);
    } catch {
      episodes = [];
    }
  }
  res.json({
    ...anime,
    stream: hit
      ? { slug: hit.slug, available: true, languages: ['es', 'ja'], episodes }
      : { slug: null, available: false, languages: [], episodes: [] },
  });
}));

app.get('/api/search', wrap(async (req, res) => {
  const { q = '', genre, year, status, sort = 'POPULARITY_DESC', language, page = 1 } = req.query;
  let data;
  try {
    data = await searchMedia({ q, genre, year: year ? Number(year) : undefined, status, sort, page: Number(page) });
  } catch {
    data = { items: await jikanSearch(q), hasNext: false };
  }
  let items = await enrich(data.items);
  if (language === 'es') items = items.filter((i) => i.stream.languages.includes('es'));
  if (language === 'ja') items = items.filter((i) => i.stream.languages.includes('ja'));
  res.json({ items, hasNext: data.hasNext });
}));

app.get('/api/recommendations', wrap(async (req, res) => {
  const ids = String(req.query.ids || '').split(',').map(Number).filter(Boolean).slice(0, 20);
  const recs = await recommendationsFor(ids);
  res.json({ items: await enrich(recs.map((r) => r.anime)) });
}));

app.get('/api/episodes/:slug', wrap(async (req, res) => res.json({ episodes: await getEpisodes(req.params.slug) })));

app.get('/api/sources/:slug/:episode', wrap(async (req, res) => res.json(await getServers(req.params.slug, req.params.episode))));

app.get('/api/resolve', wrap(async (req, res) => {
  if (!req.query.url) return res.status(400).json({ error: 'falta url' });
  res.json(await resolve(req.query.url));
}));

app.get('/api/play/:slug/:episode', wrap(async (req, res) => {
  const { audio = 'lat', server } = req.query;
  const data = await getServers(req.params.slug, req.params.episode);
  let pool = data.servers.filter((s) => s.audio === audio);
  if (!pool.length) pool = data.servers;
  if (server) pool = pool.filter((s) => s.server === server).concat(pool.filter((s) => s.server !== server));
  if (!pool.length) return res.status(404).json({ error: 'sin servidores' });
  res.json({ ...(await resolveWithFallback(pool)), available: data.servers, languages: data.languages, subtitles: data.subtitles });
}));

app.get('/api/stream', wrap(handleStream));
app.post('/api/admin/refresh-index', wrap(async (_req, res) => res.json(await refreshIndex())));

startJobs();

if (process.env.NODE_ENV !== 'test') app.listen(PORT, () => console.log(`backend en :${PORT}`));

export default app;
