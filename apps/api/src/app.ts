import { VersionedDatasetPublisher } from '@metroai/transit-data-ingestion';
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import type { CacheClient } from './cache/redis.js';
import { createCacheClient } from './cache/redis.js';
import { registerErrorHandler } from './common/http.js';
import { buildLoggerOptions } from './common/logger.js';
import { loadConfig, type AppConfig } from './config/env.js';
import { createDatabaseClient, type DatabaseClient } from './database/pool.js';
import { registerAirQualityModule } from './modules/air-quality/module.js';
import { registerCitiesModule } from './modules/cities/module.js';
import { registerDataHealthModule } from './modules/data-health/module.js';
import { registerIndoorRoutingModule } from './modules/indoor-routing/module.js';
import { registerJourneyPlanningModule } from './modules/journey-planning/module.js';
import { PostgresStationRepository } from './modules/stations/infrastructure/postgres-station-repository.js';
import { registerStationsModule } from './modules/stations/module.js';
import { registerTicketingModule } from './modules/ticketing/module.js';
import { registerHealthRoutes } from './observability/health.js';
import { CityAdapterRegistry } from './providers/city-adapter.js';
import { startCityCatalogAutoSync } from './providers/city-catalog-sync.js';
import {
  bootstrapPublicGtfsDatasets,
  ensureCityGtfsBootstrapped,
} from './providers/gtfs-bootstrap.js';
import { createIndianCityCatalogAdapters } from './providers/indian-city-catalog.js';

export interface BuildAppDependencies {
  readonly config: AppConfig;
  readonly db?: DatabaseClient | null;
  readonly cache?: CacheClient | null;
  readonly registry?: CityAdapterRegistry;
  readonly airQualityFetchImpl?: typeof fetch;
}

export async function buildApp(deps: BuildAppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger: buildLoggerOptions(deps.config),
    bodyLimit: deps.config.API_BODY_LIMIT_BYTES,
    requestTimeout: deps.config.API_REQUEST_TIMEOUT_MS,
    genReqId: (req) => {
      const incoming = req.headers['x-request-id'];
      if (typeof incoming === 'string' && incoming.trim().length > 0 && incoming.length <= 128) {
        return incoming.trim();
      }
      return crypto.randomUUID();
    },
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });

  await app.register(helmet);
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || deps.config.corsAllowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Origin not allowed by CORS'), false);
    },
  });

  await app.register(rateLimit, {
    max: deps.config.RATE_LIMIT_MAX,
    timeWindow: deps.config.RATE_LIMIT_WINDOW_MS,
  });

  await app.register(swagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'MetroAI Platform API',
        version: '0.1.0',
        description:
          'Multi-city metro companion API with explicit data provenance, accessibility routing, and graceful static fallbacks.',
      },
    },
  });

  app.get('/v1/openapi.json', async () => app.swagger());

  app.setErrorHandler(registerErrorHandler);

  const registry = deps.registry ?? new CityAdapterRegistry();
  if (registry.listConfigs().length === 0) {
    for (const cityAdapter of createIndianCityCatalogAdapters()) {
      registry.register(cityAdapter);
    }
  }

  const db = deps.db ?? null;
  const cache = deps.cache ?? null;

  registerHealthRoutes(app, { db, cache });
  registerCitiesModule(app, registry);
  registerDataHealthModule(app, registry);
  registerAirQualityModule(app, {
    registry,
    cache,
    ...(deps.airQualityFetchImpl ? { fetchImpl: deps.airQualityFetchImpl } : {}),
  });
  registerStationsModule(app, {
    registry,
    ...(db ? { repository: new PostgresStationRepository(db) } : {}),
    cache,
    cacheTtlSeconds: deps.config.CACHE_DEFAULT_TTL_SECONDS,
  });
  registerJourneyPlanningModule(app, registry);
  registerIndoorRoutingModule(app, registry);
  registerTicketingModule(app, { registry, config: deps.config });

  const isVercelServerless = process.env['VERCEL'] === '1';
  const stopCatalogSync = isVercelServerless
    ? () => undefined
    : startCityCatalogAutoSync(registry, {
        feedUrl: deps.config.CITY_CATALOG_FEED_URL,
        intervalMs: deps.config.CITY_CATALOG_SYNC_INTERVAL_MS,
        logger: app.log,
      });

  if (deps.config.NODE_ENV !== 'test' && deps.config.ENABLE_GTFS_AUTO_SEED === 'true') {
    const publisher = new VersionedDatasetPublisher();
    const gtfsRoutePattern =
      /^\/v1\/cities\/[^/]+\/(?:stations|journeys|indoor-routes|data-health)(?:\/|$)/;

    // Only hydrate GTFS data for routes that query station topology, routing, or dataset health.
    app.addHook('preHandler', async (request) => {
      const path = request.url.split('?')[0] ?? '';
      if (!gtfsRoutePattern.test(path)) return;
      const cityCode = (request.params as { cityCode?: unknown } | undefined)?.cityCode;
      if (typeof cityCode === 'string' && cityCode.length > 0) {
        await ensureCityGtfsBootstrapped({
          cityCode,
          registry,
          publisher,
          logger: app.log,
        });
      }
    });

    if (!isVercelServerless) {
      void bootstrapPublicGtfsDatasets(registry, publisher, app.log);
    }
  }

  app.addHook('onClose', async () => {
    stopCatalogSync();
  });

  return app;
}

let serverlessAppPromise: Promise<FastifyInstance> | null = null;

async function getServerlessApp(): Promise<FastifyInstance> {
  if (!serverlessAppPromise) {
    serverlessAppPromise = (async () => {
      const config = loadConfig();
      const db = createDatabaseClient(config);
      const cache = createCacheClient(config);
      const app = await buildApp({ config, db, cache });
      await app.ready();
      return app;
    })().catch((err: unknown) => {
      serverlessAppPromise = null;
      throw err;
    });
  }
  return serverlessAppPromise;
}

export function restoreRewrittenUrl(rawUrl: string | undefined): string {
  const urlStr = rawUrl ?? '/';
  if (!urlStr.startsWith('/api')) {
    return urlStr;
  }
  const parsed = new URL(urlStr, 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');
  if (rewrittenPath === null) {
    return urlStr;
  }
  parsed.searchParams.delete('__path');
  const normalizedPath = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
  const remainingQuery = parsed.searchParams.toString();
  return remainingQuery ? `${normalizedPath}?${remainingQuery}` : normalizedPath;
}

export default async function vercelHandler(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    req.url = restoreRewrittenUrl(req.url);
    const app = await getServerlessApp();
    await new Promise<void>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      res.once('finish', done);
      res.once('close', done);
      app.server.emit('request', req, res);
    });
  } catch {
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          error: {
            code: 'INTERNAL_ERROR',
            message: 'MetroAI API initialization failed.',
          },
        }),
      );
    }
  }
}
