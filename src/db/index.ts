import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 20000,
      keepAlive: true,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });

const TRANSIENT_DB_PATTERNS = [
  'ECONNRESET',
  'ECONNREFUSED',
  'ETIMEDOUT',
  'ENOENT',
  'ENETUNREACH',
  'EPIPE',
  'Connection terminated',
  'timeout exceeded',
  'terminating connection',
  'database system is starting up',
  'the database system is shutting down',
  '57P01',
  '57P03',
  '08006',
  '08001',
];

export function isTransientDbError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as {
    code?: string;
    message?: string;
    cause?: unknown;
    errors?: unknown[];
  };
  const combined = `${e.code || ''} ${e.message || ''}`;
  if (TRANSIENT_DB_PATTERNS.some((p) => combined.includes(p))) {
    return true;
  }
  if (Array.isArray(e.errors) && e.errors.some((inner) => isTransientDbError(inner))) {
    return true;
  }
  return e.cause ? isTransientDbError(e.cause) : false;
}

export async function withDbRetry<T>(
  operation: () => Promise<T>,
  attempts = 3,
  delayMs = 800
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      return await operation();
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1 && isTransientDbError(err)) {
        const jitter = Math.floor(Math.random() * 250);
        await new Promise((resolve) => setTimeout(resolve, delayMs * (i + 1) + jitter));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}
