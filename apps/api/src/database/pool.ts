import { Pool, type QueryResult, type QueryResultRow } from 'pg';
import type { AppConfig } from '../config/env.js';

export interface DatabaseClient {
  query<T extends QueryResultRow>(
    text: string,
    params?: readonly unknown[],
  ): Promise<QueryResult<T>>;
  ping(timeoutMs?: number): Promise<{ ok: boolean; latencyMs: number; message?: string }>;
  close(): Promise<void>;
}

export function createDatabaseClient(config: AppConfig): DatabaseClient | null {
  if (!config.DATABASE_URL) {
    return null;
  }

  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_MAX,
    idleTimeoutMillis: config.DATABASE_IDLE_TIMEOUT_MS,
    connectionTimeoutMillis: config.DATABASE_CONNECT_TIMEOUT_MS,
    statement_timeout: config.DATABASE_STATEMENT_TIMEOUT_MS,
  });

  return {
    async query<T extends QueryResultRow>(text: string, params: readonly unknown[] = []) {
      return pool.query<T>(text, [...params]);
    },
    async ping(timeoutMs = 1500) {
      const started = performance.now();
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          pool.query('SELECT 1'),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('PostgreSQL ping timeout')), timeoutMs);
          }),
        ]);
        return {
          ok: true,
          latencyMs: Math.round(performance.now() - started),
        };
      } catch (err) {
        return {
          ok: false,
          latencyMs: Math.round(performance.now() - started),
          message: err instanceof Error ? err.message : 'PostgreSQL unavailable',
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    async close() {
      await pool.end();
    },
  };
}
