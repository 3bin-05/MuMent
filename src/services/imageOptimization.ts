import imageCompression from "browser-image-compression";
import { FILE_UPLOAD_LIMITS } from "@shared/constants/programme";

export async function optimizeImageForUpload(
  file: File,
  purpose: "profile_avatar" | "submission_evidence"
): Promise<File> {
  if (file.type === "application/pdf") {
    return file;
  }

  const maxBytes =
    purpose === "profile_avatar"
      ? FILE_UPLOAD_LIMITS.PROFILE_AVATAR_MAX_BYTES
      : FILE_UPLOAD_LIMITS.EVIDENCE_IMAGE_TARGET_BYTES;

  const compressed = await imageCompression(file, {
    maxSizeMB: maxBytes / (1024 * 1024),
    maxWidthOrHeight: purpose === "profile_avatar" ? 512 : 1600,
    useWebWorker: true,
    fileType: "image/webp",
    initialQuality: 0.85,
  });

  const baseName = file.name.replace(/\.[^.]+$/, "");
  return new File([compressed], `${baseName}.webp`, { type: "image/webp" });
}
