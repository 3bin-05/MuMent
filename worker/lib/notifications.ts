import { auditLogs, notifications } from "@shared/database/schema";
import type { RequestContext } from "@worker/types";

export async function createNotification(
  ctx: RequestContext,
  params: {
    userId: string;
    type: string;
    title: string;
    message: string;
    resourceType?: string;
    resourceId?: string;
    dedupKey?: string;
  }
): Promise<void> {
  await ctx.db
    .insert(notifications)
    .values({
      id: crypto.randomUUID(),
      userId: params.userId,
      type: params.type,
      title: params.title,
      message: params.message,
      resourceType: params.resourceType ?? null,
      resourceId: params.resourceId ?? null,
      dedupKey: params.dedupKey ?? null,
      isRead: 0,
      createdAt: new Date(ctx.nowMs).toISOString(),
    })
    .onConflictDoNothing();
}

export async function writeAuditLog(
  ctx: RequestContext,
  params: {
    actorUserId: string | null;
    action: string;
    resourceType: string;
    resourceId: string;
    metadata?: Record<string, unknown>;
  }
): Promise<void> {
  await ctx.db.insert(auditLogs).values({
    id: crypto.randomUUID(),
    actorUserId: params.actorUserId,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId,
    metadataJson: params.metadata ? JSON.stringify(params.metadata) : null,
    correlationId: ctx.requestId,
    createdAt: new Date(ctx.nowMs).toISOString(),
  });
}
