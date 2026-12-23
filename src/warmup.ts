import { FastifyBaseLogger } from 'fastify';
import { cached } from './cache/cached.js';
import { CACHE_TTL } from './cache/cache.service.js';
import { tmdbClient } from './providers/tmdb/client.js';
import { animeClient } from './providers/anime/index.js';
import { list, type Loaded } from './routes/respond.js';

/**
 * Runs once after boot. Failures are only logged - warming is a nice-to-have.
 * Cache keys match the route handlers so the first real request is a cache hit.
 */
export async function warmCache(log: FastifyBaseLogger) {
  // Same keys and the same payload shape as the routes, so the first real request is a cache hit.
  const tmdbJobs: Array<[string, number, () => Promise<Loaded>]> = [
    ['trending-movies-1', CACHE_TTL.TRENDING, list((p) => tmdbClient.getTrending('movie', p), 1)],
    ['trending-tv-1', CACHE_TTL.TRENDING, list((p) => tmdbClient.getTrending('tv', p), 1)],
    ['popular-movies-1', CACHE_TTL.POPULAR, list((p) => tmdbClient.getPopular('movie', p), 1)],
    ['popular-tv-1', CACHE_TTL.POPULAR, list((p) => tmdbClient.getPopular('tv', p), 1)],
  ];

  for (const [key, ttlMs, load] of tmdbJobs) {
    try {
      await cached(key, ttlMs, load);
    } catch (error: any) {
      log.warn({ key, message: error?.message }, 'warmup (tmdb) skipped');
    }
  }

  const animeJobs: Array<[string, number, () => Promise<any>]> = [
    ['anime-airing-1', CACHE_TTL.ANIME_AIRING, () => animeClient.top({ filter: 'airing', page: 1 })],
    ['anime-top-all-all-1', CACHE_TTL.ANIME_LISTS, () => animeClient.top({ page: 1 })],
    ['anime-popular-1', CACHE_TTL.ANIME_LISTS, () => animeClient.top({ filter: 'bypopularity', page: 1 })],
    ['anime-upcoming-1', CACHE_TTL.ANIME_LISTS, () => animeClient.upcoming(1)],
  ];
  for (const [key, ttlMs, load] of animeJobs) {
    try {
      await cached(key, ttlMs, load);
    } catch (error: any) {
      log.warn({ key, message: error?.message }, 'warmup (anime) skipped');
    }
  }
  log.info('cache warm-up finished');
}
