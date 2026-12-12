import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { openDatabaseSync } from 'expo-sqlite';

import * as schema from './schema';

export type SonoraDatabase = ExpoSQLiteDatabase<typeof schema>;

let cachedExpoDb: ReturnType<typeof openDatabaseSync> | null = null;
let cachedDb: SonoraDatabase | null = null;

/**
 * Lazily opens SONORA's local SQLite database with foreign keys and live-query change notifications enabled.
 */
export function getDatabase(): SonoraDatabase {
  if (!cachedDb) {
    cachedExpoDb = openDatabaseSync('sonora.db', { enableChangeListener: true });
    cachedExpoDb.execSync('PRAGMA foreign_keys = ON;');
    cachedExpoDb.execSync('PRAGMA journal_mode = WAL;');
    cachedExpoDb.execSync('PRAGMA synchronous = NORMAL;');
    cachedDb = drizzle(cachedExpoDb, { schema });
  }
  return cachedDb;
}
