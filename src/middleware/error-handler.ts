import { FastifyReply, FastifyRequest } from 'fastify';

export function errorHandler(error: Error & { statusCode?: number; code?: string }, request: FastifyRequest, reply: FastifyReply) {
  const statusCode = error.statusCode && error.statusCode >= 400 && error.statusCode < 600 ? error.statusCode : 500;
  // Client mistakes (bad id, unknown title) are not server faults, so they do not belong in the error log.
  if (statusCode >= 500) request.log.error(error);
  else request.log.info({ statusCode, message: error.message }, 'request rejected');

  const code =
    statusCode === 404 ? 'NOT_FOUND'
    : statusCode === 429 ? 'RATE_LIMITED'
    : statusCode >= 400 && statusCode < 500 ? (error.code && /^[A-Z_]+$/.test(error.code) ? error.code : 'BAD_REQUEST')
    : statusCode >= 502 && statusCode <= 504 ? 'UPSTREAM_ERROR'
    : 'INTERNAL_ERROR';

  reply.status(statusCode).send({
    success: false,
    error: {
      code,
      message: statusCode === 500 ? 'Internal server error' : error.message || 'Request failed',
    },
  });
}
