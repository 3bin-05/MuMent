import { FieldValue, Timestamp } from "firebase-admin/firestore";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
  PayloadTooLargeError,
} from "../worker/lib/errors";
import { requireVerifiedAdminCaller } from "./auth";
import {
  createPresignedDownloadUrl,
  createPresignedUploadUrl,
  deleteBackblazeObject,
  getBackblazeConfig,
  headBackblazeObject,
  readObjectHeaderBytes,
} from "./backblaze";
import { getFirebaseAdminDb } from "./firebase-admin";
import {
  buildContentDisposition,
  buildServerObjectKey,
  completeUploadRequestSchema,
  deleteFileRequestSchema,
  downloadUrlRequestSchema,
  getMaxBytesForMime,
  getStorageLimits,
  sanitizeOriginalFileName,
  uploadUrlRequestSchema,
  validateExtensionMatchesMime,
  verifyMagicBytes,
  type AllowedB2MimeType,
} from "./validation";

const DEFAULT_CHALLENGE_ID = "audere-26";

function toMillis(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "string") {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

/**
 * POST /api/storage/upload-url
 * Verifies identity & permissions, validates file constraints, reserves a pending
 * metadata record in `evidence/{uploadId}`, and returns a short-lived presigned PUT URL.
 */
export async function handleStorageUploadUrl(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const b2Config = getBackblazeConfig(env);
  const limits = getStorageLimits(env);

  const rawBody = await request.json().catch(() => null);
  const parsed = uploadUrlRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid upload request parameters.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const maxBytes = getMaxBytesForMime(input.contentType, limits);
  if (input.fileSize > maxBytes) {
    const limitLabel =
      maxBytes < 1024 * 1024
        ? `${Math.round(maxBytes / 1024)} KB`
        : `${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB`;
    throw new PayloadTooLargeError(
      `File exceeds the maximum allowed size of ${limitLabel} for ${input.contentType}.`
    );
  }

  const sanitizedFileName = sanitizeOriginalFileName(input.fileName);
  const canonicalExt = validateExtensionMatchesMime(sanitizedFileName, input.contentType);

  const db = getFirebaseAdminDb(env);
  const challengeId = input.challengeId || DEFAULT_CHALLENGE_ID;
  const nowMs = Date.now();

  let ownerUid = caller.uid;
  let enrollmentId: string | null = null;
  let submissionId = input.submissionId || "pending";

  if (input.category === "certificate" || input.category === "resource") {
    if (caller.role !== "admin") {
      throw new ForbiddenError(
        "FORBIDDEN",
        "Only administrators may upload certificates or programme resources."
      );
    }
    if (input.category === "certificate" && input.targetUserId) {
      ownerUid = input.targetUserId;
    }
  } else {
    // Student daily-task submission attachment checks
    enrollmentId = `${challengeId}_${caller.uid}`;
    if (caller.role !== "admin") {
      const goalSnap = await db.collection("personalGoals").doc(enrollmentId).get();
      const goalStatus = goalSnap.exists
        ? String((goalSnap.data() ?? {})["verificationStatus"] ?? "")
        : "";
      if (goalStatus !== "approved") {
        throw new ForbiddenError(
          "GOAL_NOT_APPROVED",
          "Daily task attachments unlock only after your personal goal is approved."
        );
      }

      if (input.dayId) {
        const daySnap = await db
          .collection("challenges")
          .doc(challengeId)
          .collection("days")
          .doc(input.dayId)
          .get();
        if (!daySnap.exists) {
          throw new BadRequestError("Referenced challenge day was not found.");
        }
        const dayData = (daySnap.data() ?? {}) as Record<string, unknown>;
        const openMs = toMillis(dayData["submissionOpenAt"]);
        const closeMs = toMillis(dayData["effectiveCloseAt"] ?? dayData["submissionCloseAt"]);
        if (openMs !== null && closeMs !== null && (nowMs < openMs || nowMs >= closeMs)) {
          throw new ForbiddenError(
            "WINDOW_CLOSED",
            "The submission window for this challenge day is not currently open."
          );
        }
      }
    }

    if (input.submissionId) {
      const subSnap = await db.collection("submissions").doc(input.submissionId).get();
      if (subSnap.exists) {
        const subData = (subSnap.data() ?? {}) as Record<string, unknown>;
        if (subData["uid"] !== caller.uid && caller.role !== "admin") {
          throw new ForbiddenError("FORBIDDEN", "You cannot upload files to another student's submission.");
        }
        if (subData["status"] === "verified" && caller.role !== "admin") {
          throw new ForbiddenError(
            "SUBMISSION_LOCKED",
            "Verified submissions cannot accept replacement attachments."
          );
        }
      }
      submissionId = input.submissionId;
    } else if (input.dayId) {
      submissionId = `${enrollmentId}_${input.dayId}`;
    }

    // Bound pending uploads per user to limit abandoned object accumulation
    const pendingSnap = await db
      .collection("evidence")
      .where("ownerUid", "==", caller.uid)
      .where("status", "==", "pending")
      .limit(limits.maxPendingUploadsPerUser + 1)
      .get();

    const activePendingCount = pendingSnap.docs.filter((d) => {
      const exp = toMillis((d.data() ?? {})["expiresAt"]);
      return exp === null || exp > nowMs;
    }).length;

    if (activePendingCount >= limits.maxPendingUploadsPerUser) {
      throw new BadRequestError(
        "You have too many unfinished pending uploads. Wait a few minutes or remove unused uploads before trying again."
      );
    }
  }

  const uploadId = crypto.randomUUID();
  const objectKey = buildServerObjectKey({
    category: input.category,
    ownerUid,
    challengeId,
    submissionId,
    resourceId: input.resourceId,
    uploadId,
    canonicalExt,
  });

  const expiresAtMs = nowMs + limits.uploadUrlExpirySeconds * 1000;

  // Reserve pending metadata record server-side BEFORE issuing the presigned URL
  await db.collection("evidence").doc(uploadId).set({
    id: uploadId,
    fileId: uploadId,
    provider: "backblaze-b2",
    bucket: b2Config.bucketName,
    objectKey,
    category: input.category,
    purpose: input.category === "daily-task" ? "submission_evidence" : input.category,
    ownerUid,
    uploaderUid: caller.uid,
    enrollmentId,
    submissionId: input.submissionId ?? null,
    challengeId,
    dayId: input.dayId ?? null,
    fileName: sanitizedFileName,
    originalFilename: sanitizedFileName,
    contentType: input.contentType,
    expectedContentType: input.contentType,
    format: canonicalExt,
    expectedSize: input.fileSize,
    bytes: input.fileSize,
    size: input.fileSize,
    status: "pending",
    expiresAt: Timestamp.fromMillis(expiresAtMs),
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  const uploadUrl = await createPresignedUploadUrl({
    config: b2Config,
    objectKey,
    contentType: input.contentType,
    contentLength: input.fileSize,
    expiresInSeconds: limits.uploadUrlExpirySeconds,
  });

  return jsonResponse(
    {
      uploadId,
      fileId: uploadId,
      uploadUrl,
      objectKey,
      expiresIn: limits.uploadUrlExpirySeconds,
      expiresAt: expiresAtMs,
      requiredHeaders: {
        "Content-Type": input.contentType,
      },
    },
    201,
    requestId
  );
}

/**
 * POST /api/storage/complete-upload
 * Confirms the object exists in Backblaze B2, validates actual stored size and magic bytes,
 * deletes invalid/oversized/spoofed objects immediately, and marks metadata as `validated`.
 */
export async function handleStorageCompleteUpload(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const b2Config = getBackblazeConfig(env);
  const limits = getStorageLimits(env);

  const rawBody = await request.json().catch(() => null);
  const parsed = completeUploadRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("A valid uploadId is required.");
  }

  const { uploadId } = parsed.data;
  const db = getFirebaseAdminDb(env);
  const evRef = db.collection("evidence").doc(uploadId);
  const evSnap = await evRef.get();

  if (!evSnap.exists) {
    throw new NotFoundError("Upload reservation not found.");
  }

  const data = (evSnap.data() ?? {}) as Record<string, unknown>;
  if (data["provider"] !== "backblaze-b2") {
    throw new BadRequestError("Upload record does not belong to Backblaze B2 storage.");
  }

  const ownerUid = String(data["ownerUid"] ?? "");
  const uploaderUid = String(data["uploaderUid"] ?? ownerUid);
  if (ownerUid !== caller.uid && uploaderUid !== caller.uid && caller.role !== "admin") {
    throw new ForbiddenError("FORBIDDEN", "You cannot finalize another user's upload.");
  }

  const currentStatus = String(data["status"] ?? "");
  // Idempotent return if already finalized
  if (currentStatus === "validated" || currentStatus === "attached") {
    return jsonResponse(
      {
        fileId: uploadId,
        provider: "backblaze-b2",
        objectKey: String(data["objectKey"] ?? ""),
        fileName: String(data["fileName"] ?? data["originalFilename"] ?? "file"),
        contentType: String(data["contentType"] ?? "application/octet-stream"),
        size: Number(data["size"] ?? data["bytes"] ?? 0),
        status: currentStatus,
        uploadedAt:
          data["validatedAt"] instanceof Timestamp
            ? data["validatedAt"].toDate().toISOString()
            : new Date().toISOString(),
      },
      200,
      requestId
    );
  }

  if (currentStatus !== "pending") {
    throw new ConflictError("UPLOAD_NOT_PENDING", `Upload cannot be finalized (status: ${currentStatus}).`);
  }

  const objectKey = String(data["objectKey"] ?? "");
  const expectedMime = String(data["expectedContentType"] ?? data["contentType"] ?? "") as AllowedB2MimeType;
  const fileName = String(data["fileName"] ?? data["originalFilename"] ?? "file");
  const expiresAtMs = toMillis(data["expiresAt"]);

  if (expiresAtMs !== null && Date.now() > expiresAtMs + 60_000) {
    await deleteBackblazeObject(b2Config, objectKey).catch(() => {});
    await evRef.update({
      status: "expired",
      updatedAt: FieldValue.serverTimestamp(),
    });
    throw new BadRequestError("Upload authorization has expired. Please upload the file again.");
  }

  const head = await headBackblazeObject(b2Config, objectKey);
  if (!head.exists) {
    throw new BadRequestError(
      "Uploaded file was not found in storage yet. Wait for the transfer to finish and retry."
    );
  }

  const maxAllowed = getMaxBytesForMime(expectedMime, limits);
  if (head.contentLength <= 0 || head.contentLength > maxAllowed) {
    await deleteBackblazeObject(b2Config, objectKey).catch(() => {});
    await evRef.update({
      status: "rejected",
      rejectionReason: "INVALID_SIZE",
      updatedAt: FieldValue.serverTimestamp(),
    });
    throw new PayloadTooLargeError("Uploaded file exceeded the permitted size limit and was removed.");
  }

  // Inspect actual header magic bytes (reads only first 32 bytes, not full file)
  const headerBytes = await readObjectHeaderBytes(b2Config, objectKey, 32);
  if (!verifyMagicBytes(headerBytes, expectedMime)) {
    await deleteBackblazeObject(b2Config, objectKey).catch(() => {});
    await evRef.update({
      status: "rejected",
      rejectionReason: "MAGIC_BYTES_MISMATCH",
      updatedAt: FieldValue.serverTimestamp(),
    });
    throw new BadRequestError(
      "Uploaded file content does not match the declared image/PDF format and was rejected."
    );
  }

  await evRef.update({
    status: "validated",
    size: head.contentLength,
    bytes: head.contentLength,
    etag: head.etag,
    expiresAt: null,
    validatedAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return jsonResponse(
    {
      fileId: uploadId,
      provider: "backblaze-b2",
      objectKey,
      fileName,
      contentType: expectedMime,
      size: head.contentLength,
      status: "validated",
      uploadedAt: new Date().toISOString(),
    },
    200,
    requestId
  );
}

/**
 * POST /api/storage/download-url
 * Looks up trusted attachment metadata by `fileId`, verifies ownership or admin role,
 * and returns a short-lived presigned GET URL. Never signs arbitrary client object keys.
 */
export async function handleStorageDownloadUrl(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const b2Config = getBackblazeConfig(env);
  const limits = getStorageLimits(env);

  const rawBody = await request.json().catch(() => null);
  const parsed = downloadUrlRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("A valid fileId is required.");
  }

  const { fileId, disposition } = parsed.data;
  const db = getFirebaseAdminDb(env);
  const evSnap = await db.collection("evidence").doc(fileId).get();

  if (!evSnap.exists) {
    throw new NotFoundError("Attachment metadata not found.");
  }

  const data = (evSnap.data() ?? {}) as Record<string, unknown>;
  if (data["provider"] !== "backblaze-b2") {
    throw new BadRequestError("Requested file is not stored in Backblaze B2.");
  }

  const ownerUid = String(data["ownerUid"] ?? "");
  const category = String(data["category"] ?? "daily-task");
  const isResource = category === "resource";

  let authorized = isResource || ownerUid === caller.uid || caller.role === "admin";

  // Active assigned mentors may download/preview private evidence for their assigned students ONLY
  if (!authorized && caller.role === "mentor") {
    const [mentorSnap, ownerUserSnap] = await Promise.all([
      db.collection("mentors").doc(caller.uid).get(),
      ownerUid ? db.collection("users").doc(ownerUid).get() : Promise.resolve(null),
    ]);
    const mentorIsActive = mentorSnap.exists && (mentorSnap.data() ?? {})["isActive"] === true;
    const ownerAssignedMentor = ownerUserSnap?.exists
      ? String((ownerUserSnap.data() ?? {})["assignedMentorId"] ?? "")
      : "";
    if (mentorIsActive && ownerAssignedMentor === caller.uid) {
      authorized = true;
    }
  }

  if (!authorized) {
    throw new ForbiddenError("FORBIDDEN", "You are not authorized to access this attachment.");
  }

  const status = String(data["status"] ?? "");
  if (status !== "validated" && status !== "attached") {
    throw new ForbiddenError(
      "FILE_NOT_AVAILABLE",
      "This file has not passed verification or is no longer available."
    );
  }

  const objectKey = String(data["objectKey"] ?? "");
  if (!objectKey) {
    throw new NotFoundError("Attachment storage reference is missing.");
  }

  const contentType = String(data["contentType"] ?? "application/octet-stream");
  const fileName = String(data["fileName"] ?? data["originalFilename"] ?? "attachment");
  const size = Number(data["size"] ?? data["bytes"] ?? 0);

  const contentDisposition = buildContentDisposition(disposition, fileName);
  const downloadUrl = await createPresignedDownloadUrl({
    config: b2Config,
    objectKey,
    contentType,
    contentDisposition,
    expiresInSeconds: limits.downloadUrlExpirySeconds,
  });

  return jsonResponse(
    {
      fileId,
      downloadUrl,
      expiresIn: limits.downloadUrlExpirySeconds,
      expiresAt: Date.now() + limits.downloadUrlExpirySeconds * 1000,
      contentType,
      fileName,
      size,
      disposition,
    },
    200,
    requestId
  );
}

/**
 * POST /api/storage/delete-file  (and DELETE /api/storage/:fileId)
 * Allows owners to delete ONLY unattached (`pending` or `validated`) uploads,
 * preventing deletion of attached/historical submission evidence.
 */
export async function handleStorageDeleteFile(
  request: Request,
  requestId: string,
  fileIdOverride?: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const b2Config = getBackblazeConfig(env);

  let fileId = fileIdOverride?.trim() || "";
  if (!fileId) {
    const rawBody = await request.json().catch(() => null);
    const parsed = deleteFileRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new BadRequestError("A valid fileId is required.");
    }
    fileId = parsed.data.fileId;
  }

  const db = getFirebaseAdminDb(env);
  const evRef = db.collection("evidence").doc(fileId);
  const evSnap = await evRef.get();

  if (!evSnap.exists) {
    throw new NotFoundError("Attachment metadata not found.");
  }

  const data = (evSnap.data() ?? {}) as Record<string, unknown>;
  if (data["provider"] !== "backblaze-b2") {
    throw new BadRequestError("Requested file is not stored in Backblaze B2.");
  }

  const ownerUid = String(data["ownerUid"] ?? "");
  const uploaderUid = String(data["uploaderUid"] ?? ownerUid);
  if (ownerUid !== caller.uid && uploaderUid !== caller.uid && caller.role !== "admin") {
    throw new ForbiddenError("FORBIDDEN", "You are not authorized to delete this file.");
  }

  const status = String(data["status"] ?? "");
  if (status === "attached" && caller.role !== "admin") {
    throw new BadRequestError("Attached submission evidence cannot be deleted.");
  }
  if (status === "deleted") {
    return jsonResponse({ ok: true, fileId, status: "deleted" }, 200, requestId);
  }

  const objectKey = String(data["objectKey"] ?? "");
  if (objectKey) {
    await deleteBackblazeObject(b2Config, objectKey);
  }

  await evRef.update({
    status: "deleted",
    deletedAt: FieldValue.serverTimestamp(),
    deletedBy: caller.uid,
    updatedAt: FieldValue.serverTimestamp(),
  });

  return jsonResponse({ ok: true, fileId, status: "deleted" }, 200, requestId);
}
