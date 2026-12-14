import type { FastifyInstance } from 'fastify';
import type { CacheClient } from '../cache/redis.js';
import type { DatabaseClient } from '../database/pool.js';

export interface HealthDependencies {
  readonly db: DatabaseClient | null;
  readonly cache: CacheClient | null;
}

export function registerHealthRoutes(app: FastifyInstance, deps: HealthDependencies): void {
  app.get(
    '/',
    {
      schema: {
        tags: ['observability'],
        summary: 'API service root overview',
      },
    },
    async () => ({
      status: 'ok' as const,
      service: 'metroai-api',
      health: '/healthz',
      docs: '/v1/openapi.json',
    }),
  );

  app.get(
    '/healthz',
    {
      schema: {
        tags: ['observability'],
        summary: 'Liveness probe',
      },
    },
    async () => ({
      status: 'ok' as const,
      service: 'metroai-api',
      timestamp: new Date().toISOString(),
    }),
  );

  app.get(
    '/readyz',
    {
      schema: {
        tags: ['observability'],
        summary: 'Readiness probe checking PostgreSQL and Redis dependencies',
      },
    },
    async (_request, reply) => {
      const [dbStatus, redisStatus] = await Promise.all([
        deps.db ? deps.db.ping() : Promise.resolve(null),
        deps.cache ? deps.cache.ping() : Promise.resolve(null),
      ]);

      const postgres =
        dbStatus === null
          ? { status: 'not_configured' as const }
          : dbStatus.ok
            ? { status: 'up' as const, latencyMs: dbStatus.latencyMs }
            : {
                status: 'down' as const,
                latencyMs: dbStatus.latencyMs,
                message: dbStatus.message ?? 'unavailable',
              };

      const redis =
        redisStatus === null
          ? { status: 'not_configured' as const }
          : redisStatus.ok
            ? { status: 'up' as const, latencyMs: redisStatus.latencyMs }
            : {
                status: 'degraded' as const,
                latencyMs: redisStatus.latencyMs,
                message: redisStatus.message ?? 'unavailable',
              };

      const isPostgresDown = postgres.status === 'down';
      const overallStatus = isPostgresDown
        ? 'not_ready'
        : redis.status === 'degraded'
          ? 'degraded'
          : 'ready';

      const statusCode = isPostgresDown ? 503 : 200;

      return reply.status(statusCode).send({
        status: overallStatus,
        service: 'metroai-api',
        timestamp: new Date().toISOString(),
        dependencies: {
          postgres,
          redis,
        },
      });
    },
  );
}
