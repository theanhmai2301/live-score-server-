import type { FastifyReply } from 'fastify';
import { BadIdError } from '../domain/ids.js';
import { ProviderError } from '../providers/types.js';

export interface ApiError {
  error: { code: string; message: string };
}

/** Map internal errors to clean HTTP responses for the mobile clients. */
export function sendError(reply: FastifyReply, err: unknown): FastifyReply {
  if (err instanceof BadIdError) {
    return reply.code(400).send({ error: { code: 'BAD_ID', message: err.message } });
  }
  if (err instanceof ProviderError) {
    // Upstream provider failure -> 502 Bad Gateway (or 504 on timeout/quota retryable).
    const status = err.retryable ? 504 : 502;
    return reply.code(status).send({ error: { code: 'PROVIDER_ERROR', message: err.message } });
  }
  const message = err instanceof Error ? err.message : 'Internal error';
  if (/no provider configured/i.test(message)) {
    return reply.code(501).send({ error: { code: 'NOT_IMPLEMENTED', message } });
  }
  return reply.code(500).send({ error: { code: 'INTERNAL', message } });
}

/** A standard 404 with a typed body. */
export function notFound(reply: FastifyReply, message = 'Not found'): FastifyReply {
  return reply.code(404).send({ error: { code: 'NOT_FOUND', message } });
}
