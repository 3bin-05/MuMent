import { z } from "zod";
import {
  buildSignedPrivateDownloadUrl,
  getCloudinaryConfig,
  signCloudinaryParams,
  validateMediaUploadRequest,
} from "@worker/lib/cloudinary";
import {
  BadRequestError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "@worker/lib/errors";
import {
  readFirestoreDocumentWithCallerToken,
  requireVerifiedFirebaseUser,
} from "@worker/lib/firebase-auth";
import type { RequestContext } from "@worker/types";

const signUploadBodySchema = z
  .object({
    purpose: z.enum(["profile_avatar", "submission_evidence"]),
    mimeType: z.enum(["image/webp", "image/jpeg", "image/png", "application/pdf"]),
    fileSize: z.number().int().positive().max(2 * 1024 * 1024),
    originalFilename: z.string().trim().min(1).max(180),
    challengeDayId: z.string().trim().max(80).nullable().optional(),
  })
  .strict();

const confirmUploadBodySchema = z
  .object({
    evidenceId: z.string().trim().min(8).max(80),
    publicId: z.string().trim().min(4).max(260),
    bytes: z.number().int().positive().max(2 * 1024 * 1024 + 4096),
    format: z.string().trim().max(20),
    purpose: z.enum(["profile_avatar", "submission_evidence"]),
  })
  .strict();

const authorizeDownloadBodySchema = z
  .object({
    evidenceId: z.string().trim().min(8).max(80),
  })
  .strict();

export async function handleSignMediaUpload(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const caller = await requireVerifiedFirebaseUser(request, ctx.env);
  const config = getCloudinaryConfig(ctx.env);

  const rawBody = await request.json().catch(() => null);
  const parsed = signUploadBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid media upload request.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const rules = validateMediaUploadRequest(input.purpose, input.mimeType, input.fileSize);

  const envFolder = ctx.env.ENVIRONMENT === "production" ? "prod" : "dev";
  const evidenceId = crypto.randomUUID();
  const folder =
    input.purpose === "profile_avatar"
      ? `ument/${envFolder}/avatars/${caller.uid}`
      : `ument/${envFolder}/evidence/${caller.uid}`;
  const publicId = `${folder}/${evidenceId}`;
  const uploadType: "upload" | "authenticated" =
    input.purpose === "profile_avatar" ? "upload" : "authenticated";
  const timestamp = Math.floor(ctx.nowMs / 1000);

  const signParams: Record<string, string | number> = {
    allowed_formats: rules.allowedFormats.join(","),
    public_id: publicId,
    timestamp,
    type: uploadType,
  };

  const signature = await signCloudinaryParams(signParams, config.apiSecret);

  return jsonResponse(
    {
      evidenceId,
      cloudName: config.cloudName,
      apiKey: config.apiKey,
      timestamp,
      signature,
      publicId,
      uploadType,
      resourceType: rules.resourceType,
      allowedFormats: rules.allowedFormats,
      folder,
      maxBytes: rules.maxBytes,
    },
    201,
    ctx.requestId
  );
}

export async function handleConfirmMediaUpload(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const caller = await requireVerifiedFirebaseUser(request, ctx.env);
  const rawBody = await request.json().catch(() => null);
  const parsed = confirmUploadBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid upload confirmation payload.");
  }

  const input = parsed.data;
  const envFolder = ctx.env.ENVIRONMENT === "production" ? "prod" : "dev";
  const expectedPrefix =
    input.purpose === "profile_avatar"
      ? `ument/${envFolder}/avatars/${caller.uid}/`
      : `ument/${envFolder}/evidence/${caller.uid}/`;

  if (!input.publicId.startsWith(expectedPrefix)) {
    throw new ForbiddenError("INVALID_ASSET_PATH", "Asset public_id does not match owner scope.");
  }

  return jsonResponse({ valid: true, evidenceId: input.evidenceId }, 200, ctx.requestId);
}

export async function handleAuthorizeMediaDownload(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const caller = await requireVerifiedFirebaseUser(request, ctx.env);
  const config = getCloudinaryConfig(ctx.env);
  const projectId = ctx.env.FIREBASE_PROJECT_ID!.trim();

  const rawBody = await request.json().catch(() => null);
  const parsed = authorizeDownloadBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("evidenceId is required.");
  }

  const fields = await readFirestoreDocumentWithCallerToken(
    projectId,
    "evidence",
    parsed.data.evidenceId,
    caller.idToken
  );

  if (!fields) {
    throw new NotFoundError("Evidence metadata not found or access denied.");
  }

  const ownerUid = String(fields["ownerUid"]?.["stringValue"] ?? "");
  if (ownerUid !== caller.uid && caller.role !== "admin") {
    throw new ForbiddenError("FORBIDDEN", "You are not authorized to access this evidence file.");
  }

  const publicId = String(fields["publicId"]?.["stringValue"] ?? "");
  const resourceType =
    fields["resourceType"]?.["stringValue"] === "raw" ? ("raw" as const) : ("image" as const);
  const deliveryType =
    fields["deliveryType"]?.["stringValue"] === "upload"
      ? ("upload" as const)
      : ("authenticated" as const);
  const format = String(fields["format"]?.["stringValue"] ?? "");

  if (!publicId) {
    throw new NotFoundError("Evidence asset identifier is missing.");
  }

  const timestampSec = Math.floor(ctx.nowMs / 1000);
  const expiresAtSec = timestampSec + 300; // 5-minute expiring access URL

  const downloadUrl = await buildSignedPrivateDownloadUrl({
    config,
    publicId,
    resourceType,
    deliveryType,
    format,
    attachment: resourceType === "raw",
    expiresAtSec,
    timestampSec,
  });

  return jsonResponse(
    {
      downloadUrl,
      expiresAt: expiresAtSec * 1000,
    },
    200,
    ctx.requestId
  );
}

export async function handleDeleteMediaAsset(
  request: Request,
  ctx: RequestContext,
  evidenceId: string
): Promise<Response> {
  const caller = await requireVerifiedFirebaseUser(request, ctx.env);
  const config = getCloudinaryConfig(ctx.env);
  const projectId = ctx.env.FIREBASE_PROJECT_ID!.trim();

  const fields = await readFirestoreDocumentWithCallerToken(
    projectId,
    "evidence",
    evidenceId,
    caller.idToken
  );
  if (!fields) {
    throw new NotFoundError("Evidence file not found.");
  }

  const ownerUid = String(fields["ownerUid"]?.["stringValue"] ?? "");
  if (ownerUid !== caller.uid) {
    throw new ForbiddenError("FORBIDDEN", "Only the owner can delete unattached evidence.");
  }

  const status = String(fields["status"]?.["stringValue"] ?? "");
  if (status === "attached") {
    throw new BadRequestError("Attached submission evidence cannot be deleted.");
  }

  const publicId = String(fields["publicId"]?.["stringValue"] ?? "");
  const resourceType = fields["resourceType"]?.["stringValue"] === "raw" ? "raw" : "image";
  const deliveryType =
    fields["deliveryType"]?.["stringValue"] === "upload" ? "upload" : "authenticated";

  if (publicId) {
    const timestamp = Math.floor(ctx.nowMs / 1000);
    const signature = await signCloudinaryParams(
      { public_id: publicId, timestamp, type: deliveryType },
      config.apiSecret
    );
    const form = new URLSearchParams({
      public_id: publicId,
      type: deliveryType,
      timestamp: String(timestamp),
      api_key: config.apiKey,
      signature,
    });
    await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/${resourceType}/destroy`,
      {
        method: "POST",
        body: form,
      }
    );
  }

  return jsonResponse({ ok: true, id: evidenceId }, 200, ctx.requestId);
}
