# Changelog

## 1.5.2
- Anime details now include `trailerKey` (the YouTube id of the MyAnimeList trailer) when there is one, so apps can show a trailer preview.

## 1.5.1
- Title logos: ask TMDB for English and language-neutral logos (`include_image_language=en,null`), so more titles get a logo.
- GitHub Actions: compile check on every push, and a keep-warm ping (07:00-23:00 IST) so the first request is not a 30 second cold start.

## 1.5.0
- **Per-visitor rate limit.** The server now trusts Render's proxy (`trustProxy`), so the 300 requests per minute limit applies to each visitor instead of everyone together.
- **Honest errors.** A missing title is a 404, a bad id or page a 400, TMDB limits or outages a 502/503/504. Before, all of these were 500. The rate-limit reply is now a real 429.
- **Cache safety net everywhere.** Every movie, TV, person and search route uses `cached()`: identical simultaneous requests make one TMDB call, and if TMDB fails the last known copy is served (`cached: true`). List responses keep `meta.totalPages` on cache hits.
- **Search:** "Loki", "loki" and " loki " share one cache entry. `?q=` works as well as `?query=`.
- **Filters:** `/discover/{movie,tv}/filter` drops unknown parameter names, sorts them for a stable cache key, and keeps adult titles off by default.
- **New:** `GET /api/v1/tv/:id/latest`, a small payload with `lastEpisode` and `nextEpisode`, for "new episodes" rows. It reuses the cached details of `/tv/:id`.
- Short `Cache-Control` (60 s) on successful `/api/v1` reads. `/health` reports the version from `package.json`. `CORS_ORIGINS` is honoured.
