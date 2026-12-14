import type { FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from './errors.js';

export function sendSuccess<T>(
  reply: FastifyReply,
  request: FastifyRequest,
  data: T,
  statusCode = 200,
) {
  return reply.status(statusCode).send({
    data,
    meta: {
      requestId: request.id,
      timestamp: new Date().toISOString(),
    },
  });
}

export function registerErrorHandler(error: unknown, request: FastifyRequest, reply: FastifyReply) {
  if (error instanceof AppError) {
    return reply.status(error.statusCode).send({
      error: {
        code: error.code,
        message: error.message,
        requestId: request.id,
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    });
  }

  if (error instanceof ZodError) {
    return reply.status(400).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        requestId: request.id,
        details: {
          issues: error.issues.map((issue) => ({
            path: issue.path.join('.'),
            message: issue.message,
          })),
        },
      },
    });
  }

  const fastifyErr = error as { statusCode?: number; code?: string; message?: string };
  if (fastifyErr.statusCode === 429) {
    return reply.status(429).send({
      error: {
        code: 'RATE_LIMITED',
        message: 'Too many requests; please retry shortly.',
        requestId: request.id,
      },
    });
  }

  if (fastifyErr.statusCode && fastifyErr.statusCode >= 400 && fastifyErr.statusCode < 500) {
    return reply.status(fastifyErr.statusCode).send({
      error: {
        code: 'VALIDATION_ERROR',
        message: fastifyErr.message ?? 'Invalid request',
        requestId: request.id,
      },
    });
  }

  request.log.error({ err: error, requestId: request.id }, 'Unhandled API error');

  return reply.status(500).send({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
      requestId: request.id,
    },
  });
}
