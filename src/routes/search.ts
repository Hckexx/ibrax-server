import { FastifyInstance } from 'fastify';
import { tmdbClient } from '../providers/tmdb/client.js';
import { CACHE_TTL } from '../cache/cache.service.js';
import { parsePage, parseQuery } from '../lib/params.js';
import { list, send } from './respond.js';

export async function searchRoutes(app: FastifyInstance) {
  const searchRoute = (paths: string[], kind: 'multi' | 'movie' | 'tv') => {
    for (const path of paths) {
      app.get(path, async (request, reply) => {
        const q = request.query as any;
        const query = parseQuery(q.query ?? q.q);
        const page = parsePage(q.page);
        // "Loki", "loki" and " loki " are the same search, so they share one cache entry.
        const key = `search-${kind}-${query.toLowerCase()}-${page}`;
        const fetch = kind === 'multi' ? (p: number) => tmdbClient.searchMulti(query, p) : (p: number) => tmdbClient.search(kind, query, p);
        return send(reply, key, CACHE_TTL.SEARCH, list(fetch, page));
      });
    }
  };
  searchRoute(['/api/v1/search', '/api/v1/search/multi'], 'multi');
  searchRoute(['/api/v1/search/movie'], 'movie');
  searchRoute(['/api/v1/search/tv'], 'tv');
}
