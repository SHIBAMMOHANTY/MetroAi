import { z } from 'zod';

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('0.0.0.0'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  CORS_ALLOWED_ORIGINS: z.string().default('http://localhost:8081,http://localhost:19006'),
  API_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(5000),
  API_BODY_LIMIT_BYTES: z.coerce.number().int().min(1024).max(5_242_880).default(1_048_576),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).max(10_000).default(120),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  DATABASE_URL: z.string().min(1).optional(),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  DATABASE_IDLE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120_000).default(30_000),
  DATABASE_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(500).max(15_000).default(3000),
  DATABASE_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(500).max(30_000).default(4000),
  REDIS_URL: z.string().min(1).optional(),
  REDIS_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(500).max(15_000).default(2000),
  CACHE_DEFAULT_TTL_SECONDS: z.coerce.number().int().min(10).max(86_400).default(300),
  CITY_CATALOG_FEED_URL: z.string().url().optional(),
  CITY_CATALOG_SYNC_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(60_000)
    .max(86_400_000)
    .default(3_600_000),
  ENABLE_GTFS_AUTO_SEED: z.enum(['true', 'false']).default('true'),
  ALLOW_IN_MEMORY_CATALOG: z.enum(['true', 'false']).optional(),
  ONDC_SUBSCRIBER_ID: z.string().min(1).optional(),
  ONDC_GATEWAY_URL: z.string().url().optional(),
  ONDC_BAP_URI: z.string().url().optional(),
});

export type AppConfig = z.infer<typeof EnvSchema> & {
  readonly corsAllowedOrigins: readonly string[];
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = EnvSchema.parse(env);
  const isServerlessFallbackAllowed =
    env['VERCEL'] === '1' || parsed.ALLOW_IN_MEMORY_CATALOG === 'true';

  if (parsed.NODE_ENV === 'production' && !parsed.DATABASE_URL && !isServerlessFallbackAllowed) {
    throw new Error('DATABASE_URL is required in production');
  }

  const corsAllowedOrigins = parsed.CORS_ALLOWED_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  return {
    ...parsed,
    corsAllowedOrigins,
  };
}
