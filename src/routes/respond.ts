import type { FastifyReply } from 'fastify';
import { cached } from '../cache/cached.js';

/** What a route loads: the payload, plus optional paging info. This whole object is what gets cached. */
export type Loaded<T = unknown> = { data: T; meta?: Record<string, unknown> };

/**
 * One place for the cache-aside pattern: a fresh cached copy is served first, ten identical requests at once
 * cause one TMDB call, and if TMDB fails the last known copy is served (marked `cached: true`).
 */
export async function send<T>(reply: FastifyReply, key: string, ttlMs: number, load: () => Promise<Loaded<T>>) {
  const { data: loaded, stale } = await cached(key, ttlMs, load);
  const body: Record<string, unknown> = { success: true, data: loaded.data };
  if (loaded.meta) body.meta = stale ? { ...loaded.meta, cached: true } : loaded.meta;
  if (stale) body.cached = true;
  return reply.send(body);
}

/** A TMDB paged list: results plus { page, totalPages }. */
export const list = (fetch: (page: number) => Promise<any>, page: number) => async (): Promise<Loaded> => {
  const d = await fetch(page);
  return { data: d?.results ?? [], meta: { page, totalPages: d?.total_pages } };
};

/** A single TMDB object, optionally reduced by `pick`. */
export const item = <T>(fetch: () => Promise<T>, pick?: (d: T) => unknown) => async (): Promise<Loaded> => {
  const d = await fetch();
  return { data: pick ? pick(d) : d };
};
