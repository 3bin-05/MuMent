import { apiFetch } from "@/lib/api";
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  B2_UPLOAD_LIMITS,
} from "@shared/constants/programme";
import type { AttachmentSummary } from "@shared/types/domain";

export type UploadCategory = "daily-task" | "certificate" | "resource";

export interface UploadUrlRequest {
  fileName: string;
  fileSize: number;
  contentType: string;
  category?: UploadCategory;
  submissionId?: string;
  challengeId?: string;
  dayId?: string;
  targetUserId?: string;
  resourceId?: string;
}

export interface UploadUrlResponse {
  uploadId: string;
  fileId: string;
  uploadUrl: string;
  objectKey: string;
  expiresIn: number;
  expiresAt: number;
  requiredHeaders: Record<string, string>;
}

export interface CompleteUploadResponse {
  fileId: string;
  provider: "backblaze-b2";
  objectKey: string;
  fileName: string;
  contentType: string;
  size: number;
  status: "validated" | "attached";
  uploadedAt: string;
}

export interface DownloadUrlResponse {
  fileId: string;
  downloadUrl: string;
  expiresIn: number;
  expiresAt: number;
  contentType: string;
  fileName: string;
  size: number;
  disposition: "inline" | "attachment";
}

export function validateAttachmentFileClient(
  file: File,
  options?: { skipSizeCheck?: boolean }
): string | null {
  const mime = file.type.toLowerCase();
  if (!(ALLOWED_EVIDENCE_MIME_TYPES as readonly string[]).includes(mime)) {
    return "Unsupported file format. Please upload a JPEG, PNG, WebP image, or PDF document.";
  }

  const lowerName = file.name.toLowerCase();
  const ext = lowerName.includes(".") ? lowerName.slice(lowerName.lastIndexOf(".") + 1) : "";
  const validExtMap: Record<string, string[]> = {
    "image/jpeg": ["jpg", "jpeg"],
    "image/png": ["png"],
    "image/webp": ["webp"],
    "application/pdf": ["pdf"],
  };
  if (!ext || !validExtMap[mime]?.includes(ext)) {
    return `File extension ".${ext || "none"}" does not match the detected file type (${mime}).`;
  }

  if (file.size <= 0) {
    return "The selected file appears to be empty.";
  }

  if (!options?.skipSizeCheck) {
    const maxBytes =
      mime === "application/pdf"
        ? B2_UPLOAD_LIMITS.PDF_MAX_BYTES
        : B2_UPLOAD_LIMITS.IMAGE_MAX_BYTES;
    if (file.size > maxBytes) {
      const limitLabel =
        maxBytes < 1024 * 1024
          ? `${Math.round(maxBytes / 1024)} KB`
          : `${Math.round((maxBytes / (1024 * 1024)) * 10) / 10} MB`;
      return `${mime === "application/pdf" ? "PDF" : "Image"} exceeds the ${limitLabel} limit.`;
    }
  }

  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export async function requestB2UploadUrl(params: {
  getIdToken: () => Promise<string | null>;
  input: UploadUrlRequest;
  signal?: AbortSignal;
}): Promise<UploadUrlResponse> {
  return apiFetch<UploadUrlResponse>("/api/storage/upload-url", {
    method: "POST",
    getToken: params.getIdToken,
    body: JSON.stringify(params.input),
    signal: params.signal,
  });
}

/**
 * Direct browser -> Backblaze B2 upload via XMLHttpRequest for real byte-level progress
 * and reliable user cancellation without routing file bytes through Vercel Functions.
 */
export function uploadFileDirectToB2(params: {
  uploadUrl: string;
  file: File;
  headers: Record<string, string>;
  onProgress?: (percent: number, loadedBytes: number, totalBytes: number) => void;
  signal?: AbortSignal;
}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();

    const handleAbort = () => {
      xhr.abort();
    };

    if (params.signal) {
      if (params.signal.aborted) {
        reject(new DOMException("Upload cancelled.", "AbortError"));
        return;
      }
      params.signal.addEventListener("abort", handleAbort, { once: true });
    }

    const cleanup = () => {
      if (params.signal) {
        params.signal.removeEventListener("abort", handleAbort);
      }
    };

    xhr.open("PUT", params.uploadUrl, true);
    for (const [k, v] of Object.entries(params.headers)) {
      xhr.setRequestHeader(k, v);
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && params.onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        params.onProgress(pct, event.loaded, event.total);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        params.onProgress?.(100, params.file.size, params.file.size);
        resolve();
      } else {
        reject(
          new Error(
            xhr.status === 403
              ? "Upload authorization expired or rejected by storage (HTTP 403). Please retry."
              : `Storage upload failed (HTTP ${xhr.status}). Check your connection and retry.`
          )
        );
      }
    };

    xhr.onerror = () => {
      cleanup();
      reject(
        new Error(
          "Network error while uploading directly to Backblaze B2. Verify CORS configuration and your connection."
        )
      );
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Upload cancelled.", "AbortError"));
    };

    xhr.send(params.file);
  });
}

export async function completeB2Upload(params: {
  getIdToken: () => Promise<string | null>;
  uploadId: string;
  signal?: AbortSignal;
}): Promise<CompleteUploadResponse> {
  return apiFetch<CompleteUploadResponse>("/api/storage/complete-upload", {
    method: "POST",
    getToken: params.getIdToken,
    body: JSON.stringify({ uploadId: params.uploadId }),
    signal: params.signal,
  });
}

export async function requestB2DownloadUrl(params: {
  getIdToken: () => Promise<string | null>;
  fileId: string;
  disposition?: "inline" | "attachment";
}): Promise<DownloadUrlResponse> {
  return apiFetch<DownloadUrlResponse>("/api/storage/download-url", {
    method: "POST",
    getToken: params.getIdToken,
    body: JSON.stringify({
      fileId: params.fileId,
      disposition: params.disposition ?? "inline",
    }),
  });
}

export async function deleteB2UnattachedFile(params: {
  getIdToken: () => Promise<string | null>;
  fileId: string;
}): Promise<{ ok: boolean; fileId: string; status: string }> {
  return apiFetch<{ ok: boolean; fileId: string; status: string }>("/api/storage/delete-file", {
    method: "POST",
    getToken: params.getIdToken,
    body: JSON.stringify({ fileId: params.fileId }),
  });
}

export function toAttachmentSummary(res: CompleteUploadResponse): AttachmentSummary {
  return {
    fileId: res.fileId,
    provider: "backblaze-b2",
    objectKey: res.objectKey,
    fileName: res.fileName,
    contentType: res.contentType,
    size: res.size,
    status: res.status,
    uploadedAt: res.uploadedAt,
  };
}
