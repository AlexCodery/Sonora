import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { drizzle } from 'drizzle-orm/expo-sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { SonoraDatabase } from '@/db/client';
import * as schema from '@/db/schema';

function normalizeParam(value: unknown): string | number | Uint8Array | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (value instanceof Uint8Array) return value;
  return String(value);
}

/**
 * Wraps Node's built-in node:sqlite DatabaseSync with the subset of Expo's SQLiteDatabase
 * sync API used by drizzle-orm/expo-sqlite so repository tests run against real SQLite.
 */
function createExpoCompatibleSqliteClient(nativeDb: DatabaseSync): SQLiteDatabase {
  const client = {
    execSync(source: string) {
      nativeDb.exec(source);
    },
    prepareSync(source: string) {
      const stmt = nativeDb.prepare(source);

      const bindParams = (params: unknown) => {
        if (Array.isArray(params)) {
          return params.map(normalizeParam);
        }
        return [];
      };

      return {
        executeSync(params: unknown) {
          const bound = bindParams(params);
          stmt.setReturnArrays(false);
          const isSelect =
            /^\s*(select|with)\b/i.test(source) ||
            (/^\s*pragma\b/i.test(source) && !source.includes('=')) ||
            /\breturning\b/i.test(source);
          if (isSelect) {
            const rows = stmt.all(...bound) as Record<string, unknown>[];
            return {
              changes: 0,
              lastInsertRowId: 0,
              getAllSync: () => rows,
              getFirstSync: () => rows[0] ?? null,
            };
          }
          const result = stmt.run(...bound);
          return {
            changes: Number(result.changes),
            lastInsertRowId: Number(result.lastInsertRowid),
            getAllSync: () => [],
            getFirstSync: () => null,
          };
        },
        executeForRawResultSync(params: unknown) {
          const bound = bindParams(params);
          stmt.setReturnArrays(true);
          const rows = stmt.all(...bound) as unknown[][];
          return {
            getAllSync: () => rows,
            getFirstSync: () => rows[0] ?? null,
          };
        },
        finalizeSync() {},
      };
    },
  };

  return client as unknown as SQLiteDatabase;
}

export function createTestDatabase(): { db: SonoraDatabase; close: () => void } {
  const nativeDb = new DatabaseSync(':memory:');
  nativeDb.exec('PRAGMA foreign_keys = ON;');

  const migrationPath = path.resolve(__dirname, '../../drizzle/0000_modern_shadow_king.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const statements = migrationSql
    .split('--> statement-breakpoint')
    .map((chunk: string) => chunk.trim())
    .filter(Boolean);

  for (const sqlText of statements) {
    nativeDb.exec(sqlText);
  }

  const client = createExpoCompatibleSqliteClient(nativeDb);
  const db = drizzle(client, { schema });

  return {
    db,
    close: () => nativeDb.close(),
  };
}
