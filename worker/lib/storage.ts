import { FILE_UPLOAD_LIMITS } from "@shared/constants/programme";
import { BadRequestError, PayloadTooLargeError, ServiceUnavailableError } from "@worker/lib/errors";
import type { Env, R2BucketLike } from "@worker/types";

const devMemoryBucketStore = new Map<string, { data: Uint8Array; contentType: string }>();

/**
 * Provides an isolated in-memory R2 adapter ONLY for local development/test runs
 * when R2_BUCKET binding is not attached. Production fails closed without R2_BUCKET.
 */
export function resolveBucket(env: Env): R2BucketLike {
  if (env.R2_BUCKET) {
    return env.R2_BUCKET;
  }
  if (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test") {
    return {
      async put(key, value, options) {
        const bytes =
          value instanceof Uint8Array
            ? value
            : value instanceof ArrayBuffer
              ? new Uint8Array(value)
              : typeof value === "string"
                ? new TextEncoder().encode(value)
                : new Uint8Array(await new Response(value).arrayBuffer());
        devMemoryBucketStore.set(key, {
          data: bytes,
          contentType: options?.httpMetadata?.contentType ?? "application/octet-stream",
        });
      },
      async get(key) {
        const item = devMemoryBucketStore.get(key);
        if (!item) return null;
        return {
          key,
          size: item.data.byteLength,
          httpMetadata: { contentType: item.contentType },
          async arrayBuffer() {
            const copy = new Uint8Array(item.data.byteLength);
            copy.set(item.data);
            return copy.buffer;
          },
          body: new ReadableStream({
            start(controller) {
              controller.enqueue(item.data);
              controller.close();
            },
          }),
        };
      },
      async head(key) {
        const item = devMemoryBucketStore.get(key);
        if (!item) return null;
        return {
          key,
          size: item.data.byteLength,
          httpMetadata: { contentType: item.contentType },
        };
      },
      async delete(key) {
        devMemoryBucketStore.delete(key);
      },
    };
  }

  throw new ServiceUnavailableError(
    "STORAGE_UNAVAILABLE",
    "Evidence file storage is temporarily unavailable."
  );
}

export function getExtensionForMime(mimeType: string): string {
  switch (mimeType) {
    case "image/webp":
      return "webp";
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "application/pdf":
      return "pdf";
    default:
      throw new BadRequestError("Unsupported file MIME type.");
  }
}

export function validateUploadConstraints(
  purpose: "profile_avatar" | "submission_evidence",
  mimeType: string,
  fileSize: number
): void {
  if (purpose === "profile_avatar") {
    if (!["image/webp", "image/jpeg", "image/png"].includes(mimeType)) {
      throw new BadRequestError("Profile picture must be WebP, JPEG, or PNG.");
    }
    if (fileSize > FILE_UPLOAD_LIMITS.PROFILE_AVATAR_MAX_BYTES) {
      throw new PayloadTooLargeError("Profile picture must be 500 KB or smaller.");
    }
    return;
  }

  if (mimeType === "application/pdf") {
    if (fileSize > FILE_UPLOAD_LIMITS.EVIDENCE_PDF_MAX_BYTES) {
      throw new PayloadTooLargeError("PDF evidence must be 2 MB or smaller.");
    }
    return;
  }

  if (["image/webp", "image/jpeg", "image/png"].includes(mimeType)) {
    if (fileSize > FILE_UPLOAD_LIMITS.EVIDENCE_IMAGE_MAX_BYTES) {
      throw new PayloadTooLargeError("Evidence image must be 1 MB or smaller.");
    }
    return;
  }

  throw new BadRequestError("Unsupported file type. Only WebP, JPEG, PNG, and PDF are allowed.");
}

/**
 * Inspects file magic bytes to verify the uploaded payload matches its declared MIME type.
 * Prevents uploading disguised HTML, SVG, or executable scripts.
 */
export function verifyFileMagicBytes(bytes: Uint8Array, expectedMime: string): boolean {
  if (bytes.length < 12) return false;

  if (expectedMime === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }

  if (expectedMime === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }

  if (expectedMime === "image/webp") {
    const riff = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!);
    const webp = String.fromCharCode(bytes[8]!, bytes[9]!, bytes[10]!, bytes[11]!);
    return riff === "RIFF" && webp === "WEBP";
  }

  if (expectedMime === "application/pdf") {
    const header = String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!, bytes[4]!);
    return header === "%PDF-";
  }

  return false;
}

export function buildRandomizedObjectKey(params: {
  purpose: "profile_avatar" | "submission_evidence";
  userId: string;
  challengeId?: string;
  enrollmentId?: string;
  challengeDayId?: string;
  mimeType: string;
}): string {
  const ext = getExtensionForMime(params.mimeType);
  const randomId = crypto.randomUUID();
  if (params.purpose === "profile_avatar") {
    return `profiles/${params.userId}/${randomId}.${ext}`;
  }
  const cId = params.challengeId || "unassigned";
  const eId = params.enrollmentId || "unassigned";
  const dId = params.challengeDayId || "general";
  return `evidence/${cId}/${eId}/${dId}/${randomId}.${ext}`;
}
