import { FastifyInstance } from 'fastify';
import { tmdbClient } from '../providers/tmdb/client.js';
import { CACHE_TTL } from '../cache/cache.service.js';
import { cached } from '../cache/cached.js';
import { cleanFilters, parseGenres, parseId, parseIntIn, parsePage } from '../lib/params.js';
import { item, list, send } from './respond.js';

const first10 = (d: any) => d?.results?.slice(0, 10) ?? [];
const results = (d: any) => d?.results ?? [];

/** The newest and next episode in a small shape. TMDB calls these `last_episode_to_air` and `next_episode_to_air`. */
const slimEpisode = (e: any) =>
  e && typeof e === 'object'
    ? { season: e.season_number, episode: e.episode_number, name: e.name ?? '', airDate: e.air_date ?? null, runtime: e.runtime ?? null }
    : null;

export async function tvRoutes(app: FastifyInstance) {
  // ---------- lists ----------
  const listRoute = (path: string, key: string, ttl: number, fetch: (page: number) => Promise<any>) =>
    app.get(path, async (request, reply) => {
      const page = parsePage((request.query as any).page);
      return send(reply, `${key}-${page}`, ttl, list(fetch, page));
    });

  listRoute('/api/v1/trending/tv', 'trending-tv', CACHE_TTL.TRENDING, (p) => tmdbClient.getTrending('tv', p));
  listRoute('/api/v1/tv/popular', 'popular-tv', CACHE_TTL.POPULAR, (p) => tmdbClient.getPopular('tv', p));
  listRoute('/api/v1/tv/top-rated', 'top-rated-tv', CACHE_TTL.TOP_RATED, (p) => tmdbClient.getTopRated('tv', p));
  listRoute('/api/v1/tv/airing-today', 'airing-today-tv', CACHE_TTL.POPULAR, (p) => tmdbClient.getAiringToday(p));

  app.get('/api/v1/tv/genres', async (_request, reply) =>
    send(reply, 'tv-genres', CACHE_TTL.POPULAR, item(() => tmdbClient.getGenres('tv'), (d: any) => d?.genres ?? [])));

  app.get('/api/v1/discover/tv', async (request, reply) => {
    const q = request.query as any;
    const page = parsePage(q.page);
    const genres = parseGenres(q.with_genres);
    return send(reply, `discover-tv-${genres ?? 'all'}-${page}`, CACHE_TTL.POPULAR, list(
      (p) => tmdbClient.discoverTV({ page: String(p), sort_by: 'popularity.desc', ...(genres ? { with_genres: genres } : {}) }),
      page,
    ));
  });

  app.get('/api/v1/discover/tv/filter', async (request, reply) => {
    const params = cleanFilters(request.query);
    return send(reply, `disc-tv-filter-${JSON.stringify(params)}`, CACHE_TTL.POPULAR, async () => {
      const d = await tmdbClient.discoverWithFilters('tv', params);
      return { data: d?.results ?? [], meta: { totalPages: d?.total_pages } };
    });
  });

  app.get('/api/v1/trending/tv/day', async (_request, reply) =>
    send(reply, 'trending-tv-day', CACHE_TTL.TRENDING, item(() => tmdbClient.getTrendingDay('tv'), results)));

  // ---------- one show ----------
  const byId = (path: string, key: string, fetch: (id: number) => Promise<any>, pick?: (d: any) => unknown) =>
    app.get(`/api/v1/tv/:id${path}`, async (request, reply) => {
      const id = parseId((request.params as any).id);
      return send(reply, `${key}-${id}`, CACHE_TTL.DETAILS, item(() => fetch(id), pick));
    });

  byId('', 'tv', (id) => tmdbClient.getDetails('tv', id));
  byId('/credits', 'tv-credits', (id) => tmdbClient.getCredits('tv', id));
  byId('/similar', 'tv-similar', (id) => tmdbClient.getSimilar('tv', id), first10);
  byId('/videos', 'tv-videos', (id) => tmdbClient.getVideos('tv', id), results);
  byId('/recommendations', 'tv-rec', (id) => tmdbClient.getRecommendations('tv', id), first10);
  byId('/reviews', 'tv-reviews', (id) => tmdbClient.getReviews('tv', id), results);
  byId('/images', 'tv-images', (id) => tmdbClient.getImages('tv', id));

  /**
   * Light version of the details, for "new episodes" style rows: no seasons, no cast, no overviews.
   * Shares the cached details of /tv/:id, so it costs no extra TMDB call when the show is already cached.
   */
  app.get('/api/v1/tv/:id/latest', async (request, reply) => {
    const id = parseId((request.params as any).id);
    return send(reply, `tv-latest-${id}`, CACHE_TTL.DETAILS, async () => {
      const { data } = await cached(`tv-${id}`, CACHE_TTL.DETAILS, item(() => tmdbClient.getDetails('tv', id)));
      const d: any = data.data;
      return {
        data: {
          id: d?.id ?? id,
          name: d?.name ?? '',
          posterPath: d?.poster_path ?? null,
          status: d?.status ?? '',
          inProduction: Boolean(d?.in_production),
          numberOfSeasons: d?.number_of_seasons ?? null,
          lastEpisode: slimEpisode(d?.last_episode_to_air),
          nextEpisode: slimEpisode(d?.next_episode_to_air),
        },
      };
    });
  });

  app.get('/api/v1/tv/:id/season/:season', async (request, reply) => {
    const p = request.params as any;
    const id = parseId(p.id);
    const season = parseIntIn(p.season, 'season', 0, 200);
    return send(reply, `season-${id}-${season}`, CACHE_TTL.SEASONS, item(() => tmdbClient.getSeasonDetails(id, season)));
  });

  app.get('/api/v1/tv/:id/season/:season/episode/:episode', async (request, reply) => {
    const p = request.params as any;
    const id = parseId(p.id);
    const season = parseIntIn(p.season, 'season', 0, 200);
    const episode = parseIntIn(p.episode, 'episode', 1, 10000);
    return send(reply, `episode-${id}-${season}-${episode}`, CACHE_TTL.SEASONS, item(() => tmdbClient.getEpisodeDetails(id, season, episode)));
  });
}
