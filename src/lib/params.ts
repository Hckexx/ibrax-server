import { ApiError } from '../errors.js';

/** Positive whole number from a URL parameter, or a 400. */
export function parseId(value: unknown, what = 'id'): number {
  const text = String(value ?? '');
  const n = /^\d{1,9}$/.test(text) ? parseInt(text, 10) : NaN;
  if (!Number.isInteger(n) || n <= 0) throw new ApiError(400, `Invalid ${what}`, 'INVALID_ID');
  return n;
}

/** Whole number inside [min, max], or a 400. */
export function parseIntIn(value: unknown, what: string, min: number, max: number): number {
  const text = String(value ?? '');
  const n = /^\d{1,6}$/.test(text) ? parseInt(text, 10) : NaN;
  if (!Number.isInteger(n) || n < min || n > max) throw new ApiError(400, `Invalid ${what}`, 'BAD_REQUEST');
  return n;
}

/** ?page=. Missing or junk means page 1; TMDB allows 1 to 500. */
export function parsePage(value: unknown): number {
  const n = parseInt(String(value ?? ''), 10);
  return Number.isFinite(n) ? Math.min(500, Math.max(1, n)) : 1;
}

/** Search text: trimmed, single spaces, at most 100 characters. */
export function parseQuery(value: unknown): string {
  const q = String(value ?? '').replace(/\s+/g, ' ').trim();
  if (!q) throw new ApiError(400, 'Query parameter is required', 'INVALID_QUERY');
  if (q.length > 100) throw new ApiError(400, 'Query is too long (max 100 characters)', 'INVALID_QUERY');
  return q;
}

/** A TMDB genre list such as "28" or "28,12" or "28|12". */
export function parseGenres(value: unknown): string | undefined {
  if (value === undefined || value === '') return undefined;
  const text = String(value);
  if (!/^\d+([,|]\d+){0,9}$/.test(text)) throw new ApiError(400, 'Invalid genre list', 'BAD_REQUEST');
  return text;
}

/**
 * Free-form TMDB discover filters. Anything that is not a plain TMDB parameter name is dropped,
 * so a client cannot flood the cache with junk keys. Adult titles stay off unless asked for.
 */
export function cleanFilters(query: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  const entries = Object.entries((query ?? {}) as Record<string, unknown>)
    .filter(([k, v]) => /^[a-z_]{2,40}(\.(gte|lte))?$/.test(k) && typeof v === 'string' && v.length > 0 && v.length <= 100)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(0, 20);
  for (const [k, v] of entries) out[k] = v as string;
  if (out.page) out.page = String(parsePage(out.page));
  if (!out.include_adult) out.include_adult = 'false';
  return out;
}
