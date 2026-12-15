import { and, eq } from "drizzle-orm";
import { enrollments, evidenceFiles } from "@shared/database/schema";
import { evidenceAuthorizeSchema } from "@shared/validation/schemas";
import { requireAuthenticatedUser } from "@worker/lib/auth";
import { ensureDefaultChallengeRecord } from "@worker/lib/challenge";
import {
  BadRequestError,
  BusinessRuleError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "@worker/lib/errors";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import {
  buildRandomizedObjectKey,
  resolveBucket,
  validateUploadConstraints,
  verifyFileMagicBytes,
} from "@worker/lib/storage";
import type { RequestContext } from "@worker/types";

export async function handleAuthorizeEvidenceUpload(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "evidence_auth");

  const rawBody = await request.json().catch(() => null);
  const parsed = evidenceAuthorizeSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid evidence upload request.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  validateUploadConstraints(input.purpose, input.mimeType, input.fileSize);

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.userId, user.id), eq(enrollments.challengeId, challenge.id)))
    .limit(1);
  const enrollment = enrollmentRows[0];

  if (input.purpose === "submission_evidence" && !enrollment) {
    throw new BusinessRuleError("NO_ENROLLMENT", "Active enrollment required before uploading evidence.");
  }

  const evidenceId = crypto.randomUUID();
  const r2Key = buildRandomizedObjectKey({
    purpose: input.purpose,
    userId: user.id,
    challengeId: challenge.id,
    enrollmentId: enrollment?.id,
    challengeDayId: input.challengeDayId ?? undefined,
    mimeType: input.mimeType,
  });

  const expiresAt = new Date(ctx.nowMs + 15 * 60 * 1000).toISOString();

  await ctx.db.insert(evidenceFiles).values({
    id: evidenceId,
    ownerUserId: user.id,
    enrollmentId: enrollment?.id ?? null,
    submissionId: null,
    purpose: input.purpose,
    r2Key,
    mimeType: input.mimeType,
    originalFilename: input.originalFilename.slice(0, 180),
    fileSize: input.fileSize,
    uploadStatus: "pending",
    validationStatus: "pending",
    createdAt: new Date(ctx.nowMs).toISOString(),
    expiresAt,
  });

  return jsonResponse(
    {
      evidenceId,
      uploadUrl: `/api/evidence/upload/${evidenceId}`,
      expiresAt,
      maxBytes: input.fileSize,
    },
    201,
    ctx.requestId
  );
}

export async function handleUploadEvidenceBinary(
  request: Request,
  ctx: RequestContext,
  evidenceId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);

  const rows = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.id, evidenceId))
    .limit(1);
  const record = rows[0];
  if (!record) {
    throw new NotFoundError("Upload authorization not found.");
  }
  if (record.ownerUserId !== user.id) {
    throw new ForbiddenError("FORBIDDEN", "You do not own this upload authorization.");
  }
  if (record.uploadStatus !== "pending") {
    throw new BusinessRuleError("UPLOAD_ALREADY_COMPLETED", "This upload authorization has already been used.");
  }
  if (record.expiresAt && ctx.nowMs > Date.parse(record.expiresAt)) {
    throw new BusinessRuleError("UPLOAD_EXPIRED", "Upload authorization expired. Please try uploading again.");
  }

  const contentType = request.headers.get("Content-Type")?.split(";")[0]?.trim() ?? "";
  if (contentType && contentType !== record.mimeType) {
    throw new BadRequestError("Uploaded Content-Type does not match authorized MIME type.");
  }

  const buffer = await request.arrayBuffer();
  const bytes = new Uint8Array(buffer);

  validateUploadConstraints(record.purpose, record.mimeType, bytes.byteLength);
  if (bytes.byteLength > record.fileSize + 1024) {
    throw new BadRequestError("Uploaded file size exceeded authorized size.");
  }

  if (!verifyFileMagicBytes(bytes, record.mimeType)) {
    await ctx.db
      .update(evidenceFiles)
      .set({ validationStatus: "rejected" })
      .where(eq(evidenceFiles.id, record.id));
    throw new BadRequestError(
      "File signature does not match declared file format. Upload rejected for security."
    );
  }

  const bucket = resolveBucket(ctx.env);
  await bucket.put(record.r2Key, bytes, {
    httpMetadata: { contentType: record.mimeType },
    customMetadata: {
      ownerUserId: user.id,
      evidenceId: record.id,
    },
  });

  await ctx.db
    .update(evidenceFiles)
    .set({
      fileSize: bytes.byteLength,
      uploadStatus: "uploaded",
      validationStatus: "valid",
    })
    .where(eq(evidenceFiles.id, record.id));

  return jsonResponse(
    {
      evidenceId: record.id,
      fileSize: bytes.byteLength,
      mimeType: record.mimeType,
      uploadStatus: "uploaded",
      validationStatus: "valid",
    },
    200,
    ctx.requestId
  );
}

export async function handleCompleteEvidenceUpload(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  const body = (await request.json().catch(() => null)) as { evidenceId?: string } | null;
  if (!body?.evidenceId) {
    throw new BadRequestError("evidenceId is required.");
  }

  const rows = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.id, body.evidenceId))
    .limit(1);
  const record = rows[0];
  if (!record) throw new NotFoundError("Evidence file not found.");
  if (record.ownerUserId !== user.id) throw new ForbiddenError();

  const bucket = resolveBucket(ctx.env);
  const head = await bucket.head(record.r2Key);
  if (!head) {
    throw new BusinessRuleError("OBJECT_MISSING", "Uploaded file could not be verified in storage.");
  }

  return jsonResponse(
    {
      evidenceId: record.id,
      mimeType: record.mimeType,
      fileSize: head.size,
      uploadStatus: record.uploadStatus,
      validationStatus: record.validationStatus,
    },
    200,
    ctx.requestId
  );
}

export async function handleGetEvidenceFile(
  request: Request,
  ctx: RequestContext,
  evidenceId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);

  const rows = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.id, evidenceId))
    .limit(1);
  const record = rows[0];
  if (!record || record.uploadStatus === "deleted") {
    throw new NotFoundError("Evidence file not found.");
  }

  // Only the owner or an active Turso-verified administrator may retrieve private evidence
  if (record.ownerUserId !== user.id && user.role !== "admin") {
    throw new ForbiddenError("FORBIDDEN", "You are not authorized to access this evidence file.");
  }

  if (record.validationStatus !== "valid") {
    throw new ForbiddenError("EVIDENCE_UNVALIDATED", "File failed validation and cannot be served.");
  }

  const bucket = resolveBucket(ctx.env);
  const object = await bucket.get(record.r2Key);
  if (!object) {
    throw new NotFoundError("Evidence object missing from storage.");
  }

  const isPdf = record.mimeType === "application/pdf";
  const safeName = record.originalFilename.replace(/[^a-zA-Z0-9._-]/g, "_");

  const headers = new Headers({
    "Content-Type": record.mimeType,
    "Content-Length": String(object.size),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": isPdf
      ? `attachment; filename="${safeName}"`
      : `inline; filename="${safeName}"`,
    "X-Correlation-Id": ctx.requestId,
  });

  const payload = await object.arrayBuffer();
  return new Response(payload, { status: 200, headers });
}

export async function handleDeleteEvidenceFile(
  request: Request,
  ctx: RequestContext,
  evidenceId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  const rows = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(eq(evidenceFiles.id, evidenceId))
    .limit(1);
  const record = rows[0];
  if (!record) throw new NotFoundError("Evidence file not found.");
  if (record.ownerUserId !== user.id) throw new ForbiddenError();

  if (record.submissionId) {
    throw new BusinessRuleError(
      "EVIDENCE_IN_USE",
      "Evidence attached to a committed submission cannot be deleted directly."
    );
  }

  try {
    const bucket = resolveBucket(ctx.env);
    await bucket.delete(record.r2Key);
  } catch {
    // Allow logical deletion even if storage bucket is unreachable
  }

  await ctx.db
    .update(evidenceFiles)
    .set({ uploadStatus: "deleted" })
    .where(eq(evidenceFiles.id, record.id));

  return jsonResponse({ ok: true, id: record.id }, 200, ctx.requestId);
}
