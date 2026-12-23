import { FastifyInstance } from 'fastify';
import { tmdbClient } from '../providers/tmdb/client.js';
import { CACHE_TTL } from '../cache/cache.service.js';
import { parseId } from '../lib/params.js';
import { item, send } from './respond.js';

export async function personRoutes(app: FastifyInstance) {
  const byId = (path: string, key: string, fetch: (id: number) => Promise<any>, pick?: (d: any) => unknown) =>
    app.get(`/api/v1/person/:id${path}`, async (request, reply) => {
      const id = parseId((request.params as any).id);
      return send(reply, `${key}-${id}`, CACHE_TTL.DETAILS, item(() => fetch(id), pick));
    });

  byId('', 'person', (id) => tmdbClient.getPerson(id));
  byId('/movie-credits', 'person-movie', (id) => tmdbClient.getPersonCredits(id, 'movie'), (d: any) => d?.cast ?? []);
  byId('/tv-credits', 'person-tv', (id) => tmdbClient.getPersonCredits(id, 'tv'), (d: any) => d?.cast ?? []);
}
