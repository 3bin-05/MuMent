import { doc, serverTimestamp, setDoc, type Firestore } from "firebase/firestore";
import { apiFetch } from "@/lib/api";

export interface SignedUploadInitResponse {
  evidenceId: string;
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  publicId: string;
  uploadType: "upload" | "authenticated";
  resourceType: "image" | "raw";
  allowedFormats: string[];
  folder: string;
  maxBytes: number;
}

export interface UploadedEvidenceMetadata {
  evidenceId: string;
  cloudinaryAssetId: string;
  publicId: string;
  resourceType: "image" | "raw";
  deliveryType: "upload" | "authenticated";
  format: string;
  bytes: number;
  originalFilename: string;
  secureUrl: string | null;
}

export async function uploadMediaToCloudinary(params: {
  db: Firestore;
  uid: string;
  enrollmentId?: string;
  getIdToken: () => Promise<string | null>;
  file: File;
  purpose: "profile_avatar" | "submission_evidence";
  challengeDayId?: string;
}): Promise<UploadedEvidenceMetadata> {
  const { db, uid, enrollmentId, getIdToken, file, purpose, challengeDayId } = params;

  const signed = await apiFetch<SignedUploadInitResponse>("/api/media/sign-upload", {
    method: "POST",
    getToken: getIdToken,
    body: JSON.stringify({
      purpose,
      mimeType: file.type,
      fileSize: file.size,
      originalFilename: file.name,
      challengeDayId: challengeDayId ?? null,
    }),
  });

  // Upload directly from browser to Cloudinary using server-signed parameters
  const form = new FormData();
  form.append("file", file);
  form.append("api_key", signed.apiKey);
  form.append("timestamp", String(signed.timestamp));
  form.append("signature", signed.signature);
  form.append("public_id", signed.publicId);
  form.append("type", signed.uploadType);
  form.append("allowed_formats", signed.allowedFormats.join(","));

  const uploadEndpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(signed.cloudName)}/${signed.resourceType}/upload`;
  const cldRes = await fetch(uploadEndpoint, {
    method: "POST",
    body: form,
  });

  if (!cldRes.ok) {
    const errBody = (await cldRes.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(errBody?.error?.message || "Cloudinary upload failed.");
  }

  const uploaded = (await cldRes.json()) as {
    asset_id: string;
    public_id: string;
    resource_type: "image" | "raw";
    type: "upload" | "authenticated";
    format?: string;
    bytes: number;
    secure_url?: string;
    width?: number;
    height?: number;
  };

  if (uploaded.bytes > signed.maxBytes + 2048) {
    throw new Error("Uploaded media exceeded the permitted file size limit.");
  }

  const confirmed = await apiFetch<{ valid: boolean }>("/api/media/confirm-upload", {
    method: "POST",
    getToken: getIdToken,
    body: JSON.stringify({
      evidenceId: signed.evidenceId,
      publicId: uploaded.public_id,
      bytes: uploaded.bytes,
      format: uploaded.format || "",
      purpose,
    }),
  });

  if (!confirmed.valid) {
    throw new Error("Uploaded media could not be validated.");
  }

  // Persist Firestore metadata (never store reusable private URLs for private submission evidence)
  const isAvatar = purpose === "profile_avatar";
  await setDoc(doc(db, "evidence", signed.evidenceId), {
    id: signed.evidenceId,
    ownerUid: uid,
    enrollmentId: enrollmentId ?? null,
    submissionId: null,
    purpose,
    cloudinaryAssetId: uploaded.asset_id,
    publicId: uploaded.public_id,
    resourceType: uploaded.resource_type,
    deliveryType: uploaded.type,
    format: uploaded.format ?? (file.type === "application/pdf" ? "pdf" : "webp"),
    bytes: uploaded.bytes,
    width: uploaded.width ?? null,
    height: uploaded.height ?? null,
    originalFilename: file.name.slice(0, 180),
    publicUrl: isAvatar ? (uploaded.secure_url ?? null) : null,
    status: "validated",
    createdAt: serverTimestamp(),
  });

  return {
    evidenceId: signed.evidenceId,
    cloudinaryAssetId: uploaded.asset_id,
    publicId: uploaded.public_id,
    resourceType: uploaded.resource_type,
    deliveryType: uploaded.type,
    format: uploaded.format ?? "webp",
    bytes: uploaded.bytes,
    originalFilename: file.name,
    secureUrl: isAvatar ? (uploaded.secure_url ?? null) : null,
  };
}

export async function authorizePrivateEvidenceDownload(params: {
  getIdToken: () => Promise<string | null>;
  evidenceId: string;
}): Promise<{ downloadUrl: string; expiresAt: number }> {
  return apiFetch<{ downloadUrl: string; expiresAt: number }>("/api/media/authorize-download", {
    method: "POST",
    getToken: params.getIdToken,
    body: JSON.stringify({ evidenceId: params.evidenceId }),
  });
}
