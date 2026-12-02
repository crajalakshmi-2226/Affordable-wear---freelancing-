import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import type { Pool as PgPool } from 'pg';
import * as schema from './schema';

const { Pool } = pg;

declare global {
  var _postgresPool: PgPool | undefined;
}

export function isValidPostgresConnectionString(value?: string): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!/^postgres(?:ql)?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return Boolean(parsed.hostname || parsed.searchParams.get('host'));
  } catch {
    return false;
  }
}

export const createPool = () => {
  if (!global._postgresPool) {
    const rawConnectionString = process.env.DATABASE_URL?.trim();
    const hasValidConnectionString =
      isValidPostgresConnectionString(rawConnectionString);

    if (rawConnectionString && !hasValidConnectionString) {
      console.warn(
        'Ignoring invalid DATABASE_URL (expected postgres:// or postgresql://); using SQL_HOST configuration instead.'
      );
    }

    const connectionString = hasValidConnectionString
      ? rawConnectionString
      : undefined;
    const useSsl =
      process.env.PGSSL === 'true' ||
      process.env.PGSSLMODE === 'require' ||
      Boolean(connectionString && /sslmode=require/i.test(connectionString));

    global._postgresPool = connectionString
      ? new Pool({
          connectionString,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
          max: 10,
          connectionTimeoutMillis: 15000,
        })
      : new Pool({
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER,
          password: process.env.SQL_PASSWORD,
          database: process.env.SQL_DB_NAME,
          ssl: useSsl ? { rejectUnauthorized: false } : undefined,
          max: 10,
          connectionTimeoutMillis: 15000,
        });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
export type DbClient = typeof db;
