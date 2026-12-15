import { FILE_UPLOAD_LIMITS } from "@shared/constants/programme";
import { BadRequestError, PayloadTooLargeError, ServiceUnavailableError } from "@worker/lib/errors";
import type { Env } from "@worker/types";

export interface CloudinaryServerConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function getCloudinaryConfig(env: Env): CloudinaryServerConfig {
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || "";
  const apiKey = env.CLOUDINARY_API_KEY?.trim() || "";
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim() || "";

  if (!cloudName || !apiKey || !apiSecret) {
    throw new ServiceUnavailableError(
      "MEDIA_STORAGE_UNAVAILABLE",
      "Cloudinary media signing credentials are not configured."
    );
  }

  return { cloudName, apiKey, apiSecret };
}

export function validateMediaUploadRequest(
  purpose: "profile_avatar" | "submission_evidence",
  mimeType: string,
  fileSize: number
): { resourceType: "image" | "raw"; allowedFormats: string[]; maxBytes: number } {
  if (purpose === "profile_avatar") {
    if (!["image/webp", "image/jpeg", "image/png"].includes(mimeType)) {
      throw new BadRequestError("Profile picture must be WebP, JPEG, or PNG.");
    }
    if (fileSize > FILE_UPLOAD_LIMITS.PROFILE_AVATAR_MAX_BYTES) {
      throw new PayloadTooLargeError("Profile picture must be 500 KB or smaller.");
    }
    return {
      resourceType: "image",
      allowedFormats: ["webp", "jpg", "jpeg", "png"],
      maxBytes: FILE_UPLOAD_LIMITS.PROFILE_AVATAR_MAX_BYTES,
    };
  }

  if (mimeType === "application/pdf") {
    if (fileSize > FILE_UPLOAD_LIMITS.EVIDENCE_PDF_MAX_BYTES) {
      throw new PayloadTooLargeError("PDF evidence must be 2 MB or smaller.");
    }
    return {
      resourceType: "raw",
      allowedFormats: ["pdf"],
      maxBytes: FILE_UPLOAD_LIMITS.EVIDENCE_PDF_MAX_BYTES,
    };
  }

  if (["image/webp", "image/jpeg", "image/png"].includes(mimeType)) {
    if (fileSize > FILE_UPLOAD_LIMITS.EVIDENCE_IMAGE_MAX_BYTES) {
      throw new PayloadTooLargeError("Evidence image must be 1 MB or smaller.");
    }
    return {
      resourceType: "image",
      allowedFormats: ["webp", "jpg", "jpeg", "png"],
      maxBytes: FILE_UPLOAD_LIMITS.EVIDENCE_IMAGE_MAX_BYTES,
    };
  }

  throw new BadRequestError("Unsupported media format. Only WebP, JPEG, PNG, and PDF are allowed.");
}

/**
 * Computes Cloudinary SHA-1 signature over sorted key=value pairs + apiSecret
 * using Web Crypto API (compatible with Cloudflare Workers).
 */
export async function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string
): Promise<string> {
  const sortedKeys = Object.keys(params).sort();
  const baseString = sortedKeys.map((k) => `${k}=${params[k]}`).join("&") + apiSecret;
  const bytes = new TextEncoder().encode(baseString);
  const digest = await crypto.subtle.digest("SHA-1", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Builds a time-limited signed Cloudinary private_download_url expiring at `expiresAtSec`.
 */
export async function buildSignedPrivateDownloadUrl(params: {
  config: CloudinaryServerConfig;
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "upload" | "authenticated";
  format: string;
  attachment: boolean;
  expiresAtSec: number;
  timestampSec: number;
}): Promise<string> {
  const signPayload: Record<string, string | number> = {
    attachment: params.attachment ? "true" : "false",
    expires_at: params.expiresAtSec,
    ...(params.resourceType === "image" && params.format ? { format: params.format } : {}),
    public_id: params.publicId,
    timestamp: params.timestampSec,
    type: params.deliveryType,
  };

  const signature = await signCloudinaryParams(signPayload, params.config.apiSecret);
  const qs = new URLSearchParams({
    api_key: params.config.apiKey,
    attachment: params.attachment ? "true" : "false",
    expires_at: String(params.expiresAtSec),
    ...(params.resourceType === "image" && params.format ? { format: params.format } : {}),
    public_id: params.publicId,
    signature,
    timestamp: String(params.timestampSec),
    type: params.deliveryType,
  });

  return `https://api.cloudinary.com/v1_1/${encodeURIComponent(params.config.cloudName)}/${params.resourceType}/download?${qs.toString()}`;
}
