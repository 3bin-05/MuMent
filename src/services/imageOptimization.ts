import imageCompression from "browser-image-compression";
import { B2_UPLOAD_LIMITS, FILE_UPLOAD_LIMITS } from "@shared/constants/programme";

export async function optimizeImageForUpload(
  file: File,
  purpose: "profile_avatar" | "submission_evidence"
): Promise<File> {
  // Never compress or re-encode PDFs (preserves text sharpness & digital signatures)
  if (file.type === "application/pdf") {
    return file;
  }

  const maxBytes =
    purpose === "profile_avatar"
      ? FILE_UPLOAD_LIMITS.PROFILE_AVATAR_MAX_BYTES
      : B2_UPLOAD_LIMITS.IMAGE_TARGET_BYTES;

  // Avoid repeatedly re-compressing already-optimized WebP images under target size
  if (file.type === "image/webp" && file.size <= maxBytes) {
    return file;
  }

  const compressed = await imageCompression(file, {
    maxSizeMB: maxBytes / (1024 * 1024),
    maxWidthOrHeight: purpose === "profile_avatar" ? 512 : 1600,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: purpose === "profile_avatar" ? 0.85 : 0.82,
  });

  // Only keep the compressed file if it actually reduced size or converted to WebP
  if (compressed.size >= file.size && file.type === "image/webp") {
    return file;
  }

  const baseName = file.name.replace(/\.[^.]+$/, "");
  return new File([compressed], `${baseName}.webp`, { type: "image/webp" });
}
