import { sql } from "drizzle-orm";
import { rateLimits } from "@shared/database/schema";
import { RateLimitError } from "@worker/lib/errors";
import type { RequestContext } from "@worker/types";

export const RATE_LIMIT_POLICIES = {
  read: { limit: 60, windowMs: 60_000 },
  profile_update: { limit: 5, windowMs: 60_000 },
  submission: { limit: 10, windowMs: 60_000 },
  evidence_auth: { limit: 5, windowMs: 60_000 },
  admin_export: { limit: 2, windowMs: 60_000 },
} as const;

export type RateLimitAction = keyof typeof RATE_LIMIT_POLICIES;

/**
 * Shared identity-based rate limiter backed by Turso atomic upsert so limits
 * remain consistent across Cloudflare Worker isolates without blocking shared college Wi-Fi IPs.
 */
export async function enforceUserRateLimit(
  ctx: RequestContext,
  userId: string,
  action: RateLimitAction
): Promise<void> {
  const policy = RATE_LIMIT_POLICIES[action];
  const windowBucket = Math.floor(ctx.nowMs / policy.windowMs);
  const bucketKey = `${action}:${userId}:${windowBucket}`;
  const resetAt = (windowBucket + 1) * policy.windowMs;

  const result = await ctx.client.execute({
    sql: `
      INSERT INTO rate_limits (bucket_key, count, reset_at)
      VALUES (?, 1, ?)
      ON CONFLICT (bucket_key) DO UPDATE SET
        count = rate_limits.count + 1
      RETURNING count, reset_at;
    `,
    args: [bucketKey, resetAt],
  });

  const row = result.rows[0];
  const count = Number(row?.["count"] ?? 1);
  if (count > policy.limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - ctx.nowMs) / 1000));
    throw new RateLimitError(retryAfterSeconds);
  }

  // Opportunistic lightweight cleanup of expired buckets (~2% of calls)
  if (Math.random() < 0.02) {
    await ctx.db.delete(rateLimits).where(sql`${rateLimits.resetAt} < ${ctx.nowMs - 300_000}`);
  }
}
