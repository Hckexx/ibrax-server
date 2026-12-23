import { FastifyInstance } from 'fastify';
import { tmdbClient } from '../providers/tmdb/client.js';
import { CACHE_TTL } from '../cache/cache.service.js';
import { cleanFilters, parseGenres, parseId, parsePage } from '../lib/params.js';
import { item, list, send } from './respond.js';

const first10 = (d: any) => d?.results?.slice(0, 10) ?? [];
const results = (d: any) => d?.results ?? [];

export async function movieRoutes(app: FastifyInstance) {
  // ---------- lists ----------
  const listRoute = (path: string, key: string, ttl: number, fetch: (page: number) => Promise<any>) =>
    app.get(path, async (request, reply) => {
      const page = parsePage((request.query as any).page);
      return send(reply, `${key}-${page}`, ttl, list(fetch, page));
    });

  listRoute('/api/v1/trending/movies', 'trending-movies', CACHE_TTL.TRENDING, (p) => tmdbClient.getTrending('movie', p));
  listRoute('/api/v1/movies/popular', 'popular-movies', CACHE_TTL.POPULAR, (p) => tmdbClient.getPopular('movie', p));
  listRoute('/api/v1/movies/top-rated', 'top-rated-movies', CACHE_TTL.TOP_RATED, (p) => tmdbClient.getTopRated('movie', p));
  listRoute('/api/v1/movies/upcoming', 'upcoming-movies', CACHE_TTL.POPULAR, (p) => tmdbClient.getUpcoming(p));
  listRoute('/api/v1/movies/now-playing', 'now-playing-movies', CACHE_TTL.POPULAR, (p) => tmdbClient.getNowPlaying(p));

  app.get('/api/v1/movies/genres', async (_request, reply) =>
    send(reply, 'movie-genres', CACHE_TTL.POPULAR, item(() => tmdbClient.getGenres('movie'), (d: any) => d?.genres ?? [])));

  // ---------- discover ----------
  const discoverRoute = (path: string, genreParam: string) =>
    app.get(path, async (request, reply) => {
      const q = request.query as any;
      const page = parsePage(q.page);
      const genres = parseGenres(q[genreParam]);
      return send(reply, `discover-movie-${genres ?? 'all'}-${page}`, CACHE_TTL.POPULAR, list(
        (p) => tmdbClient.discover('movie', { page: String(p), sort_by: 'popularity.desc', ...(genres ? { with_genres: genres } : {}) }),
        page,
      ));
    });
  discoverRoute('/api/v1/discover/movies', 'genre');
  discoverRoute('/api/v1/discover/movie', 'with_genres');

  app.get('/api/v1/discover/movie/filter', async (request, reply) => {
    const params = cleanFilters(request.query);
    return send(reply, `disc-movie-filter-${JSON.stringify(params)}`, CACHE_TTL.POPULAR, async () => {
      const d = await tmdbClient.discoverWithFilters('movie', params);
      return { data: d?.results ?? [], meta: { totalPages: d?.total_pages } };
    });
  });

  app.get('/api/v1/trending/movies/day', async (_request, reply) =>
    send(reply, 'trending-movies-day', CACHE_TTL.TRENDING, item(() => tmdbClient.getTrendingDay('movie'), results)));

  // ---------- one movie ----------
  const byId = (path: string, key: string, fetch: (id: number) => Promise<any>, pick?: (d: any) => unknown) =>
    app.get(`/api/v1/movies/:id${path}`, async (request, reply) => {
      const id = parseId((request.params as any).id);
      return send(reply, `${key}-${id}`, CACHE_TTL.DETAILS, item(() => fetch(id), pick));
    });

  byId('', 'movie', (id) => tmdbClient.getDetails('movie', id));
  byId('/credits', 'movie-credits', (id) => tmdbClient.getCredits('movie', id));
  byId('/similar', 'movie-similar', (id) => tmdbClient.getSimilar('movie', id), first10);
  byId('/videos', 'movie-videos', (id) => tmdbClient.getVideos('movie', id), results);
  byId('/recommendations', 'movie-rec', (id) => tmdbClient.getRecommendations('movie', id), first10);
  byId('/reviews', 'movie-reviews', (id) => tmdbClient.getReviews('movie', id), results);
  byId('/images', 'movie-images', (id) => tmdbClient.getImages('movie', id));
  byId('/keywords', 'movie-keywords', (id) => tmdbClient.getKeywords(id), (d: any) => d?.keywords ?? d?.results ?? []);
  byId('/external-ids', 'movie-ext', (id) => tmdbClient.getExternalIds('movie', id));
}
