import { and, desc, eq } from "drizzle-orm";
import { announcements, notifications } from "@shared/database/schema";
import { requireAuthenticatedUser } from "@worker/lib/auth";
import { ensureDefaultChallengeRecord } from "@worker/lib/challenge";
import { ForbiddenError, jsonResponse, NotFoundError } from "@worker/lib/errors";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import type { RequestContext } from "@worker/types";

export async function handleGetNotifications(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);

  const items = await ctx.db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(100);

  const publishedAnnouncements = await ctx.db
    .select()
    .from(announcements)
    .where(and(eq(announcements.challengeId, challenge.id), eq(announcements.isPublished, 1)))
    .orderBy(desc(announcements.publishedAt))
    .limit(20);

  return jsonResponse(
    {
      notifications: items.map((n) => ({ ...n, isRead: n.isRead === 1 })),
      announcements: publishedAnnouncements,
    },
    200,
    ctx.requestId
  );
}

export async function handleMarkNotificationRead(
  request: Request,
  ctx: RequestContext,
  notificationId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "profile_update");

  const rows = await ctx.db
    .select()
    .from(notifications)
    .where(eq(notifications.id, notificationId))
    .limit(1);

  const item = rows[0];
  if (!item) {
    throw new NotFoundError("Notification not found.");
  }

  if (item.userId !== user.id) {
    throw new ForbiddenError("FORBIDDEN", "Cannot modify another participant's notification.");
  }

  const nowIso = new Date(ctx.nowMs).toISOString();
  await ctx.db
    .update(notifications)
    .set({ isRead: 1, readAt: nowIso })
    .where(eq(notifications.id, item.id));

  return jsonResponse({ ok: true, id: item.id, readAt: nowIso }, 200, ctx.requestId);
}
