import { metaCache, memo } from './cache.js';
import { postJson, getJson } from './http.js';

const ANILIST = 'https://graphql.anilist.co';
const JIKAN = 'https://api.jikan.moe/v4';

const MEDIA_FIELDS = `
  id
  title { romaji english native }
  coverImage { extraLarge large color }
  bannerImage
  description(asHtml: false)
  genres
  duration
  episodes
  averageScore
  meanScore
  popularity
  status
  season
  seasonYear
  format
  isAdult
  studios(isMain: true) { nodes { name } }
  tags { name rank }
`;

function normalise(media) {
  if (!media) return null;
  const description = (media.description || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return {
    id: media.id,
    title: media.title?.romaji || media.title?.english || media.title?.native || 'Sin título',
    englishTitle: media.title?.english ?? null,
    nativeTitle: media.title?.native ?? null,
    cover: media.coverImage?.extraLarge || media.coverImage?.large || null,
    banner: media.bannerImage || null,
    synopsis: description || 'Sin sinopsis disponible.',
    genres: media.genres || [],
    tags: (media.tags || []).filter((t) => t.rank >= 40).map((t) => t.name),
    studios: (media.studios?.nodes || []).map((s) => s.name),
    episodes: media.episodes ?? null,
    duration: media.duration ?? 24,
    score: media.averageScore ?? media.meanScore ?? null,
    popularity: media.popularity ?? 0,
    status: media.status ?? 'UNKNOWN',
    season: media.season ?? null,
    year: media.seasonYear ?? null,
    format: media.format ?? null,
  };
}

async function anilist(query, variables) {
  const data = await postJson(ANILIST, { query, variables }, { timeout: 12000 });
  if (data.errors?.length) throw new Error(data.errors[0].message);
  return data.data;
}

const LIST_QUERY = `
  query ($page: Int, $perPage: Int, $sort: [MediaSort], $status: [MediaStatus], $seasonYear: Int, $genre: [String]) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, isAdult: false, sort: $sort, status_in: $status, seasonYear: $seasonYear, genre_in: $genre) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

export async function listMedia({ sort = ['POPULARITY_DESC'], page = 1, perPage = 24, status, year, genre }) {
  const key = `list:${sort}:${page}:${perPage}:${status}:${year}:${genre}`;
  return memo(metaCache, key, async () => {
    const data = await anilist(LIST_QUERY, {
      page,
      perPage: Math.min(perPage, 50),
      sort,
      status: status || null,
      seasonYear: year || null,
      genre: genre ? [genre] : null,
    });
    return {
      hasNext: Boolean(data.Page.pageInfo.hasNextPage),
      items: (data.Page.media || []).map(normalise).filter(Boolean),
    };
  });
}

const SEARCH_QUERY = `
  query ($search: String, $page: Int, $perPage: Int, $genre: [String], $status: [MediaStatus], $seasonYear: Int, $sort: [MediaSort]) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { hasNextPage }
      media(type: ANIME, isAdult: false, search: $search, genre_in: $genre, status_in: $status, seasonYear: $seasonYear, sort: $sort) {
        ${MEDIA_FIELDS}
      }
    }
  }
`;

export async function searchMedia({ q, page = 1, perPage = 24, genre, year, status, sort = 'POPULARITY_DESC' }) {
  const key = `search:${q}:${page}:${perPage}:${genre}:${year}:${status}:${sort}`;
  return memo(metaCache, key, async () => {
    const data = await anilist(SEARCH_QUERY, {
      search: q || null,
      page,
      perPage: Math.min(perPage, 50),
      genre: genre ? [genre] : null,
      status: status ? [status] : null,
      seasonYear: year || null,
      sort: [sort],
    });
    return {
      hasNext: Boolean(data.Page.pageInfo.hasNextPage),
      items: (data.Page.media || []).map(normalise).filter(Boolean),
    };
  });
}

const DETAIL_QUERY = `
  query ($id: Int) {
    Media(id: $id, type: ANIME, isAdult: false) {
      ${MEDIA_FIELDS}
    }
  }
`;

export async function getAnime(id) {
  return memo(metaCache, `anime:${id}`, async () => {
    const data = await anilist(DETAIL_QUERY, { id: Number(id) });
    return normalise(data.Media);
  });
}

const RECS_QUERY = `
  query ($ids: [Int], $perPage: Int) {
    Page(page: 1, perPage: $perPage) {
      media(id_in: $ids, type: ANIME, isAdult: false) {
        recommendations(perPage: 12, sort: RATING_DESC) {
          nodes { rating mediaRecommendation { ${MEDIA_FIELDS} } }
        }
      }
    }
  }
`;

export async function recommendationsFor(ids) {
  if (!ids.length) return [];
  const key = `recs:${[...ids].sort().join(',')}`;
  return memo(metaCache, key, async () => {
    const data = await anilist(RECS_QUERY, { ids: ids.map(Number), perPage: 20 });
    const seen = new Set(ids.map(Number));
    const out = [];
    for (const media of data.Page.media || []) {
      for (const node of media.recommendations?.nodes || []) {
        const rec = node.mediaRecommendation;
        if (!rec || seen.has(rec.id)) continue;
        seen.add(rec.id);
        out.push({ weight: node.rating ?? 1, anime: normalise(rec) });
      }
    }
    return out.filter((r) => r.anime);
  });
}

export async function jikanSearch(q) {
  return memo(metaCache, `jikan:${q}`, async () => {
    const data = await getJson(`${JIKAN}/anime?q=${encodeURIComponent(q)}&limit=20&sfw`);
    return (data.data || []).map((a) => ({
      id: a.mal_id,
      title: a.title,
      cover: a.images?.jpg?.large_image_url ?? null,
      banner: null,
      synopsis: a.synopsis || 'Sin sinopsis disponible.',
      genres: (a.genres || []).map((g) => g.name),
      tags: (a.themes || []).map((g) => g.name),
      studios: (a.studios || []).map((s) => s.name),
      episodes: a.episodes ?? null,
      duration: 24,
      score: a.score ? Math.round(a.score * 10) : null,
      popularity: a.members ?? 0,
      status: a.airing ? 'RELEASING' : 'FINISHED',
      season: a.season ? a.season.toUpperCase() : null,
      year: a.year ?? null,
      format: a.type ?? null,
    }));
  });
}
