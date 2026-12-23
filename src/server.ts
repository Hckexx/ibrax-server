import Fastify from 'fastify';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import cors from '@fastify/cors';
import { movieRoutes } from './routes/movies.js';
import { tvRoutes } from './routes/tv.js';
import { searchRoutes } from './routes/search.js';
import { requestLogger } from './middleware/request-logger.js';
import { errorHandler } from './middleware/error-handler.js';
import { personRoutes } from './routes/person.js';
import { animeRoutes } from './routes/anime.js';
import { cache } from './cache/cache.service.js';
import { warmCache } from './warmup.js';
import rateLimit from '@fastify/rate-limit';
import { loadAnimeMap, loadBundledMap, mappingStatus } from './providers/anime-map/list.js';
import { config } from './config.js';

// One source for the version: package.json.
const VERSION: string = (() => {
  try { return JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')).version ?? 'unknown'; } catch { return 'unknown'; }
})();

// trustProxy: the server runs behind Render's proxy. Without it every visitor shares the proxy's IP,
// so the per-IP rate limit below would count the whole world as one client.
const app = Fastify({ logger: true, trustProxy: true });

app.addHook('onRequest', requestLogger);
app.setErrorHandler(errorHandler);

app.register(cors, { origin: config.cors.origins.includes('*') ? '*' : config.cors.origins });

// Short browser/app cache for successful reads. /health is excluded so uptime checks stay honest.
app.addHook('onSend', async (request, reply, payload) => {
  if (request.method === 'GET' && reply.statusCode === 200 && request.url.startsWith('/api/v1/') && !reply.hasHeader('cache-control')) {
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
  }
  return payload;
});
// Per-IP limit: generous for real use, stops one client from burning the TMDB/Jikan quota.
app.register(rateLimit, {
  max: 300,
  timeWindow: '1 minute',
  allowList: (req) => req.url === '/health',
  // statusCode is required: without it the error handler would turn this into a 500.
  errorResponseBuilder: () => ({
    statusCode: 429,
    message: 'Too many requests. Slow down for a moment.',
    success: false,
    error: { code: 'RATE_LIMITED', message: 'Too many requests. Slow down for a moment.' },
  }),
});

app.get('/health', async () => {
  return {
    status: 'ok',
    service: 'ibrax-media-api',
    version: VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    cacheEntries: cache.size,
    // Tells you at a glance if the Render env var is missing (never prints the token itself).
    tmdbTokenConfigured: Boolean(process.env.TMDB_API_TOKEN),
    features: ['movies', 'tv', 'search', 'person', 'anime'],
    animeSources: ['jikan', 'anilist'],
    animeMap: mappingStatus(),
  };
});

app.register(movieRoutes);
app.register(tvRoutes);
app.register(searchRoutes);
app.register(personRoutes);
app.register(animeRoutes);

const start = async () => {
  try {
    const port = parseInt(process.env.PORT || '3000');
    await app.listen({ port, host: '0.0.0.0' });
    console.log(`Server running on port ${port}`);
    // Fill the cache in the background so the first user after a cold start is not waiting on TMDB/Jikan.
    void warmCache(app.log);
    // Bundled copy first (instant), then refresh from the network in the background.
    loadBundledMap(app.log);
    void loadAnimeMap(app.log);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
};

start();