import { Redis } from 'ioredis';
import type { AppConfig } from '../config/env.js';

export interface CacheClient {
  getJson<T>(key: string): Promise<T | null>;
  setJson<T>(key: string, value: T, ttlSeconds: number): Promise<void>;
  ping(timeoutMs?: number): Promise<{ ok: boolean; latencyMs: number; message?: string }>;
  close(): Promise<void>;
}

/**
 * Adds bounded +/-10% jitter to TTLs to prevent synchronized cache stampedes.
 */
export function applyTtlJitter(baseSeconds: number): number {
  const jitterWindow = Math.max(1, Math.floor(baseSeconds * 0.1));
  const offset = Math.floor(Math.random() * (jitterWindow * 2 + 1)) - jitterWindow;
  return Math.max(1, baseSeconds + offset);
}

export function createCacheClient(config: AppConfig): CacheClient | null {
  if (!config.REDIS_URL) {
    return null;
  }

  const redis = new Redis(config.REDIS_URL, {
    connectTimeout: config.REDIS_CONNECT_TIMEOUT_MS,
    maxRetriesPerRequest: 1,
    lazyConnect: true,
    enableOfflineQueue: false,
  });

  // Swallow unhandled error events; callers degrade gracefully when Redis is unavailable.
  redis.on('error', () => undefined);

  return {
    async getJson<T>(key: string): Promise<T | null> {
      try {
        const raw = await redis.get(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    },
    async setJson<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
      try {
        const jittered = applyTtlJitter(ttlSeconds);
        await redis.set(key, JSON.stringify(value), 'EX', jittered);
      } catch {
        // Cache writes are disposable; never fail user requests on Redis errors.
      }
    },
    async ping(timeoutMs = 1000) {
      const started = performance.now();
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          redis.ping(),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error('Redis ping timeout')), timeoutMs);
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
          message: err instanceof Error ? err.message : 'Redis unavailable',
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    async close() {
      try {
        await redis.quit();
      } catch {
        redis.disconnect();
      }
    },
  };
}
