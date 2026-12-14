import { buildApp } from './app.js';
import { createCacheClient } from './cache/redis.js';
import { loadConfig } from './config/env.js';
import { createDatabaseClient } from './database/pool.js';

async function start(): Promise<void> {
  const config = loadConfig();
  const db = createDatabaseClient(config);
  const cache = createCacheClient(config);

  const app = await buildApp({ config, db, cache });

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    app.log.info({ signal }, 'Graceful shutdown initiated');

    try {
      await app.close();
      await Promise.allSettled([db?.close(), cache?.close()]);
      process.exit(0);
    } catch (err) {
      app.log.error({ err }, 'Error during graceful shutdown');
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  await app.listen({
    host: config.HOST,
    port: config.PORT,
  });
}

start().catch((err) => {
  process.stderr.write(
    `Failed to start MetroAI API: ${err instanceof Error ? err.message : String(err)}\n`,
  );
  process.exit(1);
});
