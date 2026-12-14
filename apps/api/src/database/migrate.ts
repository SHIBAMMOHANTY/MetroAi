import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config/env.js';
import { createDatabaseClient } from './pool.js';

async function runMigrations(): Promise<void> {
  const config = loadConfig();
  const db = createDatabaseClient(config);

  if (!db) {
    throw new Error('DATABASE_URL must be set to run database migrations.');
  }

  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const migrationsDir = path.resolve(currentDir, '../../migrations');

  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    const entries = await fs.readdir(migrationsDir);
    const sqlFiles = entries.filter((name) => name.endsWith('.sql')).sort();

    for (const fileName of sqlFiles) {
      const existing = await db.query<{ version: string }>(
        'SELECT version FROM schema_migrations WHERE version = $1',
        [fileName],
      );
      if (existing.rowCount && existing.rowCount > 0) {
        continue;
      }

      const sql = await fs.readFile(path.join(migrationsDir, fileName), 'utf8');
      await db.query('BEGIN');
      try {
        await db.query(sql);
        await db.query('INSERT INTO schema_migrations (version) VALUES ($1)', [fileName]);
        await db.query('COMMIT');
        process.stdout.write(`Applied migration ${fileName}\n`);
      } catch (err) {
        await db.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await db.close();
  }
}

runMigrations().catch((err) => {
  process.stderr.write(`Migration failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
