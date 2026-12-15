import { and, eq } from "drizzle-orm";
import { idempotencyKeys } from "@shared/database/schema";
import { ConflictError } from "@worker/lib/errors";
import type { RequestContext } from "@worker/types";

export async function sha256Hex(input: string): Promise<string> {
  const encoded = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface IdempotentReplay {
  status: number;
  body: unknown;
}

/**
 * Acquires an idempotency slot for `(userId, operation, key)`.
 * - Returns an existing committed response when the exact same key + payload repeats.
 * - Throws 409 Conflict when the key is reused with a different payload or is in progress.
 * - Returns `null` when a fresh slot has been claimed and caller may proceed.
 */
export async function claimIdempotencySlot(
  ctx: RequestContext,
  userId: string,
  operation: string,
  idempotencyKey: string,
  requestHash: string
): Promise<IdempotentReplay | null> {
  const existingRows = await ctx.db
    .select()
    .from(idempotencyKeys)
    .where(
      and(
        eq(idempotencyKeys.userId, userId),
        eq(idempotencyKeys.operation, operation),
        eq(idempotencyKeys.idempotencyKey, idempotencyKey)
      )
    )
    .limit(1);

  const existing = existingRows[0];
  if (existing) {
    if (existing.requestHash !== requestHash) {
      throw new ConflictError(
        "IDEMPOTENCY_KEY_MISMATCH",
        "This idempotency key was already used with a different submission payload."
      );
    }
    if (existing.status === "completed" && existing.responseBody && existing.responseStatus) {
      return {
        status: existing.responseStatus,
        body: JSON.parse(existing.responseBody),
      };
    }
    if (existing.status === "in_progress") {
      throw new ConflictError(
        "REQUEST_IN_PROGRESS",
        "Your previous submission request is still processing. Please wait a moment."
      );
    }
    // Previous attempt failed before commit; allow retry by resetting to in_progress
    await ctx.db
      .update(idempotencyKeys)
      .set({ status: "in_progress" })
      .where(eq(idempotencyKeys.id, existing.id));
    return null;
  }

  const expiresAt = new Date(ctx.nowMs + 48 * 60 * 60 * 1000).toISOString();
  try {
    await ctx.db.insert(idempotencyKeys).values({
      id: crypto.randomUUID(),
      userId,
      operation,
      idempotencyKey,
      requestHash,
      status: "in_progress",
      createdAt: new Date(ctx.nowMs).toISOString(),
      expiresAt,
    });
    return null;
  } catch {
    // Concurrent race on unique index; inspect committed row
    const raceRows = await ctx.db
      .select()
      .from(idempotencyKeys)
      .where(
        and(
          eq(idempotencyKeys.userId, userId),
          eq(idempotencyKeys.operation, operation),
          eq(idempotencyKeys.idempotencyKey, idempotencyKey)
        )
      )
      .limit(1);
    const race = raceRows[0];
    if (race && race.requestHash === requestHash && race.status === "completed" && race.responseBody) {
      return {
        status: race.responseStatus ?? 201,
        body: JSON.parse(race.responseBody),
      };
    }
    throw new ConflictError(
      "REQUEST_IN_PROGRESS",
      "A concurrent submission with the same request key is in progress."
    );
  }
}

export async function completeIdempotencySlot(
  ctx: RequestContext,
  userId: string,
  operation: string,
  idempotencyKey: string,
  responseStatus: number,
  responseBody: unknown
): Promise<void> {
  await ctx.db
    .update(idempotencyKeys)
    .set({
      status: "completed",
      responseStatus,
      responseBody: JSON.stringify(responseBody),
    })
    .where(
      and(
        eq(idempotencyKeys.userId, userId),
        eq(idempotencyKeys.operation, operation),
        eq(idempotencyKeys.idempotencyKey, idempotencyKey)
      )
    );
}

export async function failIdempotencySlot(
  ctx: RequestContext,
  userId: string,
  operation: string,
  idempotencyKey: string
): Promise<void> {
  await ctx.db
    .update(idempotencyKeys)
    .set({ status: "failed" })
    .where(
      and(
        eq(idempotencyKeys.userId, userId),
        eq(idempotencyKeys.operation, operation),
        eq(idempotencyKeys.idempotencyKey, idempotencyKey)
      )
    );
}
