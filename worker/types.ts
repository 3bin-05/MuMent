import type { Client } from "@libsql/client/web";
import type { DrizzleConfig } from "drizzle-orm";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type * as schema from "@shared/database/schema";

export type AppDb = LibSQLDatabase<typeof schema>;

export interface R2PutOptionsLike {
  httpMetadata?: { contentType?: string };
  customMetadata?: Record<string, string>;
}

export interface R2ObjectLike {
  key: string;
  size: number;
  httpMetadata?: { contentType?: string };
  arrayBuffer(): Promise<ArrayBuffer>;
  body: ReadableStream | null;
}

export interface R2BucketLike {
  put(key: string, value: ArrayBuffer | Uint8Array | string | ReadableStream, options?: R2PutOptionsLike): Promise<unknown>;
  get(key: string): Promise<R2ObjectLike | null>;
  head(key: string): Promise<{ key: string; size: number; httpMetadata?: { contentType?: string } } | null>;
  delete(key: string): Promise<void>;
}

export interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  R2_BUCKET?: R2BucketLike;
  TURSO_DATABASE_URL?: string;
  TURSO_AUTH_TOKEN?: string;
  WORKOS_CLIENT_ID?: string;
  WORKOS_API_KEY?: string;
  WORKOS_ISSUER?: string;
  TURNSTILE_SECRET_KEY?: string;
  ENVIRONMENT?: string;
  APP_ORIGIN?: string;
  ENABLE_DEV_AUTH_BYPASS?: string;
  DEV_JWT_SECRET?: string;
}

export interface RequestContext {
  requestId: string;
  env: Env;
  client: Client;
  db: AppDb;
  nowMs: number;
}

export type DrizzleSchemaConfig = DrizzleConfig<typeof schema>;
