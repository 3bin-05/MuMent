import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { SignJWT } from "jose";
import * as schema from "@shared/database/schema";
import { handleApiRequest } from "@worker/index";
import type { AppDb, Env } from "@worker/types";

export const TEST_JWT_SECRET = "test-secret-key-for-ument-vitest-suite-only-32chars";

export interface TestHarness {
  client: Client;
  db: AppDb;
  env: Env;
  nowMs: number;
  api: (
    method: string,
    pathUrl: string,
    options?: {
      token?: string;
      body?: unknown;
      rawBody?: BodyInit;
      headers?: Record<string, string>;
      nowMs?: number;
    }
  ) => Promise<Response>;
}

export async function createTestHarness(initialNowMs = Date.now()): Promise<TestHarness> {
  const client = createClient({ url: ":memory:" });
  await client.execute("PRAGMA foreign_keys = ON;");

  const migrationDir = path.resolve(process.cwd(), "drizzle");
  const sqlFiles = fs
    .readdirSync(migrationDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  for (const file of sqlFiles) {
    const rawSql = fs.readFileSync(path.join(migrationDir, file), "utf8");
    const statements = rawSql
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await client.execute(stmt);
    }
  }

  const db = drizzle(client, { schema });
  const env: Env = {
    ENVIRONMENT: "test",
    APP_ORIGIN: "http://localhost:5173",
    ENABLE_DEV_AUTH_BYPASS: "true",
    DEV_JWT_SECRET: TEST_JWT_SECRET,
  };

  const harness: TestHarness = {
    client,
    db,
    env,
    nowMs: initialNowMs,
    async api(method, pathUrl, options = {}) {
      const headers = new Headers(options.headers);
      if (options.token) {
        headers.set("Authorization", `Bearer ${options.token}`);
      }
      if (options.body !== undefined && !headers.has("Content-Type")) {
        headers.set("Content-Type", "application/json");
      }

      const req = new Request(`http://localhost:5173${pathUrl}`, {
        method,
        headers,
        body:
          options.rawBody !== undefined
            ? options.rawBody
            : options.body !== undefined
              ? JSON.stringify(options.body)
              : undefined,
      });

      return handleApiRequest(req, env, {
        client: client as unknown as import("@libsql/client/web").Client,
        db,
        nowMs: options.nowMs ?? harness.nowMs,
      });
    },
  };

  return harness;
}

export async function createSignedTestJwt(params: {
  sub: string;
  email: string;
  emailVerified?: boolean;
  name?: string;
}): Promise<string> {
  const secret = new TextEncoder().encode(TEST_JWT_SECRET);
  return new SignJWT({
    email: params.email,
    email_verified: params.emailVerified ?? true,
    name: params.name ?? "Test User",
    sid: `sess_${crypto.randomUUID()}`,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(params.sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(secret);
}
