import { createClient, type Client } from "@libsql/client/web";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "@shared/database/schema";
import { ServiceUnavailableError } from "@worker/lib/errors";
import type { AppDb, Env } from "@worker/types";

export interface DbConnection {
  client: Client;
  db: AppDb;
}

const TRANSIENT_ERROR_PATTERNS = [
  "SQLITE_BUSY",
  "SQLITE_LOCKED",
  "database is locked",
  "timeout",
  "ETIMEDOUT",
  "ECONNRESET",
  "fetch failed",
  "503",
];

export function isTransientDbError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message.toLowerCase();
  return TRANSIENT_ERROR_PATTERNS.some((p) => msg.includes(p.toLowerCase()));
}

/**
 * Creates a request-scoped libSQL web client and Drizzle instance.
 * Never exposes database credentials to the browser.
 */
export function createDbConnection(env: Env): DbConnection {
  if (!env.TURSO_DATABASE_URL) {
    throw new ServiceUnavailableError(
      "DATABASE_UNAVAILABLE",
      "Database configuration is unavailable."
    );
  }

  const client = createClient({
    url: env.TURSO_DATABASE_URL,
    authToken: env.TURSO_AUTH_TOKEN,
  });

  const db = drizzle(client, { schema });
  return { client, db };
}

/**
 * Executes a short database operation with bounded exponential backoff + jitter
 * ONLY for transient lock/network failures. Never retries application errors.
 */
export async function withDbRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (!isTransientDbError(err) || attempt === maxAttempts) {
        throw err;
      }
      const baseMs = 25 * Math.pow(2, attempt - 1);
      const jitterMs = Math.floor(Math.random() * 25);
      await new Promise((resolve) => setTimeout(resolve, baseMs + jitterMs));
    }
  }
  throw lastError;
}

export async function ensureForeignKeysEnabled(client: Client): Promise<void> {
  await client.execute("PRAGMA foreign_keys = ON;");
}
