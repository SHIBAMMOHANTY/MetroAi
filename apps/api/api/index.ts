import type { IncomingMessage, ServerResponse } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { buildApp } from '../src/app.js';
import { createCacheClient } from '../src/cache/redis.js';
import { loadConfig } from '../src/config/env.js';
import { createDatabaseClient } from '../src/database/pool.js';

let preparedAppPromise: Promise<FastifyInstance> | null = null;

async function getPreparedApp(): Promise<FastifyInstance> {
  if (!preparedAppPromise) {
    preparedAppPromise = (async () => {
      const config = loadConfig();
      const db = createDatabaseClient(config);
      const cache = createCacheClient(config);
      const app = await buildApp({ config, db, cache });
      await app.ready();
      return app;
    })().catch((err: unknown) => {
      preparedAppPromise = null;
      throw err;
    });
  }
  return preparedAppPromise;
}

function restoreRewrittenUrl(rawUrl: string | undefined): string {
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

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    req.url = restoreRewrittenUrl(req.url);
    const app = await getPreparedApp();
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
