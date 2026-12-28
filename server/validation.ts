import { z } from "zod";
import { BadRequestError } from "../worker/lib/errors";

export const DEFAULT_MAX_IMAGE_BYTES = 300 * 1024; // 300 KB
export const DEFAULT_MAX_PDF_BYTES = 300 * 1024; // 300 KB
export const DEFAULT_UPLOAD_URL_EXPIRY_SEC = 300; // 5 min
export const DEFAULT_DOWNLOAD_URL_EXPIRY_SEC = 600; // 10 min
export const DEFAULT_MAX_PENDING_UPLOADS_PER_USER = 10;

export const ALLOWED_B2_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export type AllowedB2MimeType = (typeof ALLOWED_B2_MIME_TYPES)[number];

export const UPLOAD_CATEGORIES = [
  "daily-task",
  "certificate",
  "resource",
] as const;

export type UploadCategory = (typeof UPLOAD_CATEGORIES)[number];

const MIME_TO_EXTENSIONS: Record<AllowedB2MimeType, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "application/pdf": ["pdf"],
};

const MIME_TO_CANONICAL_EXT: Record<AllowedB2MimeType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export interface StorageLimits {
  maxImageBytes: number;
  maxPdfBytes: number;
  uploadUrlExpirySeconds: number;
  downloadUrlExpirySeconds: number;
  maxPendingUploadsPerUser: number;
}

function parsePositiveIntEnv(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) return fallback;
  return Math.max(min, Math.min(max, parsed));
}

export function getStorageLimits(env: NodeJS.ProcessEnv = process.env): StorageLimits {
  return {
    maxImageBytes: parsePositiveIntEnv(
      env.MAX_IMAGE_UPLOAD_BYTES,
      DEFAULT_MAX_IMAGE_BYTES,
      50 * 1024,
      10 * 1024 * 1024
    ),
    maxPdfBytes: parsePositiveIntEnv(
      env.MAX_PDF_UPLOAD_BYTES,
      DEFAULT_MAX_PDF_BYTES,
      100 * 1024,
      20 * 1024 * 1024
    ),
    uploadUrlExpirySeconds: parsePositiveIntEnv(
      env.B2_UPLOAD_URL_EXPIRY_SECONDS,
      DEFAULT_UPLOAD_URL_EXPIRY_SEC,
      60,
      900
    ),
    downloadUrlExpirySeconds: parsePositiveIntEnv(
      env.B2_DOWNLOAD_URL_EXPIRY_SECONDS,
      DEFAULT_DOWNLOAD_URL_EXPIRY_SEC,
      60,
      3600
    ),
    maxPendingUploadsPerUser: parsePositiveIntEnv(
      env.MAX_PENDING_UPLOADS_PER_USER,
      DEFAULT_MAX_PENDING_UPLOADS_PER_USER,
      1,
      50
    ),
  };
}

export function getMaxBytesForMime(mimeType: AllowedB2MimeType, limits: StorageLimits): number {
  return mimeType === "application/pdf" ? limits.maxPdfBytes : limits.maxImageBytes;
}

export const uploadUrlRequestSchema = z
  .object({
    fileName: z.string().trim().min(1).max(180),
    fileSize: z.number().int().positive(),
    contentType: z.enum(ALLOWED_B2_MIME_TYPES),
    category: z.enum(UPLOAD_CATEGORIES).default("daily-task"),
    submissionId: z.string().trim().min(4).max(140).optional(),
    challengeId: z.string().trim().min(2).max(80).optional(),
    dayId: z.string().trim().min(2).max(40).optional(),
    targetUserId: z.string().trim().min(2).max(128).optional(),
    resourceId: z.string().trim().min(2).max(120).optional(),
  })
  .strict();

export const completeUploadRequestSchema = z
  .object({
    uploadId: z.string().trim().min(8).max(80),
  })
  .strict();

export const downloadUrlRequestSchema = z
  .object({
    fileId: z.string().trim().min(8).max(80),
    disposition: z.enum(["inline", "attachment"]).default("inline"),
  })
  .strict();

export const deleteFileRequestSchema = z
  .object({
    fileId: z.string().trim().min(8).max(80),
  })
  .strict();

/**
 * Strips path traversal sequences, control chars, quotes, and unsafe filename characters.
 */
export function sanitizeOriginalFileName(raw: string): string {
  const base = raw.split(/[\\/]/).pop() ?? "file";
  let withoutControls = "";
  for (let i = 0; i < base.length; i++) {
    const code = base.charCodeAt(i);
    if (code >= 0x20 && code !== 0x7f) {
      withoutControls += base[i];
    } else {
      withoutControls += "_";
    }
  }
  const cleaned = withoutControls
    .replace(/[<>:"/\\|?*]+/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  return (cleaned || "file").slice(0, 140);
}

/**
 * Validates that a file extension matches the declared MIME type and rejects executables/scripts.
 */
export function validateExtensionMatchesMime(fileName: string, mimeType: AllowedB2MimeType): string {
  const dotIdx = fileName.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === fileName.length - 1) {
    throw new BadRequestError("File must include a valid extension (.jpg, .jpeg, .png, .webp, or .pdf).");
  }
  const ext = fileName.slice(dotIdx + 1).toLowerCase();
  const allowed = MIME_TO_EXTENSIONS[mimeType];
  if (!allowed.includes(ext)) {
    throw new BadRequestError(
      `File extension ".${ext}" does not match content type "${mimeType}".`
    );
  }
  return MIME_TO_CANONICAL_EXT[mimeType];
}

function sanitizeKeySegment(segment: string): string {
  const cleaned = segment.replace(/[^a-zA-Z0-9_-]/g, "_").replace(/_+/g, "_").slice(0, 100);
  if (!cleaned || cleaned === "." || cleaned === "..") {
    throw new BadRequestError("Invalid storage identifier.");
  }
  return cleaned;
}

/**
 * Server-controlled, PII-free Backblaze B2 object key generator.
 * Clients can NEVER supply or influence arbitrary object paths.
 */
export function buildServerObjectKey(params: {
  category: UploadCategory;
  ownerUid: string;
  challengeId: string;
  submissionId: string;
  resourceId?: string;
  uploadId: string;
  canonicalExt: string;
}): string {
  const safeUid = sanitizeKeySegment(params.ownerUid);
  const safeUploadId = sanitizeKeySegment(params.uploadId);
  const safeExt = params.canonicalExt.toLowerCase();

  if (params.category === "certificate") {
    return `certificates/${safeUid}/${safeUploadId}.${safeExt}`;
  }

  if (params.category === "resource") {
    const safeResourceId = sanitizeKeySegment(params.resourceId || "general");
    return `resources/${safeResourceId}/${safeUploadId}.${safeExt}`;
  }

  const safeProgram = sanitizeKeySegment(params.challengeId);
  const safeSubmission = sanitizeKeySegment(params.submissionId);
  return `submissions/${safeUid}/${safeProgram}/${safeSubmission}/${safeUploadId}.${safeExt}`;
}

/**
 * Inspects file header magic bytes to reject spoofed MIME types or disguised executables.
 */
export function verifyMagicBytes(bytes: Uint8Array, expectedMime: AllowedB2MimeType): boolean {
  if (bytes.length < 4) return false;

  switch (expectedMime) {
    case "application/pdf":
      // "%PDF-"
      return (
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d
      );
    case "image/jpeg":
      // FF D8 FF
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/webp":
      // "RIFF" at 0..3 and "WEBP" at 8..11
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    default:
      return false;
  }
}

export function buildContentDisposition(
  disposition: "inline" | "attachment",
  fileName: string
): string {
  const safe = sanitizeOriginalFileName(fileName).replace(/["\\]/g, "_");
  const encoded = encodeURIComponent(safe);
  return `${disposition}; filename="${safe}"; filename*=UTF-8''${encoded}`;
}
