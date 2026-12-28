import { useCallback, useEffect, useRef, useState } from "react";
import { optimizeImageForUpload } from "@/services/imageOptimization";
import {
  completeB2Upload,
  deleteB2UnattachedFile,
  requestB2UploadUrl,
  toAttachmentSummary,
  uploadFileDirectToB2,
  validateAttachmentFileClient,
  type UploadCategory,
} from "@/services/storageService";
import type { AttachmentSummary } from "@shared/types/domain";

export type FileUploadState =
  | "idle"
  | "validating"
  | "compressing"
  | "authorizing"
  | "uploading"
  | "verifying"
  | "completed"
  | "failed"
  | "cancelled";

export interface UseFileUploadOptions {
  getIdToken: () => Promise<string | null>;
  category?: UploadCategory;
  challengeId?: string;
  dayId?: string;
  submissionId?: string;
  onSuccess?: (attachment: AttachmentSummary) => void;
  onError?: (message: string) => void;
}

export function useFileUpload(options: UseFileUploadOptions) {
  const { getIdToken, category = "daily-task", challengeId, dayId, submissionId, onSuccess, onError } =
    options;

  const [state, setState] = useState<FileUploadState>("idle");
  const [progress, setProgress] = useState(0);
  const [loadedBytes, setLoadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [attachment, setAttachment] = useState<AttachmentSummary | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const inFlightRef = useRef(false);
  const lastFileRef = useRef<File | null>(null);
  const pendingUploadIdRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const revokePreview = useCallback((url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  useEffect(() => {
    previewUrlRef.current = previewUrl;
  }, [previewUrl]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokePreview(previewUrlRef.current);
    };
  }, [revokePreview]);

  const startUpload = useCallback(
    async (rawFile: File) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      lastFileRef.current = rawFile;
      setError(null);
      setProgress(0);
      setLoadedBytes(0);
      setTotalBytes(rawFile.size);
      setAttachment(null);

      // Update local preview cleanly for images
      setPreviewUrl((prev) => {
        revokePreview(prev);
        return rawFile.type.startsWith("image/") ? URL.createObjectURL(rawFile) : null;
      });
      setSelectedFile(rawFile);

      const controller = new AbortController();
      abortRef.current = controller;
      let reservedUploadId: string | null = null;

      try {
        setState("validating");
        // Allow larger raw images to be compressed first; PDFs are validated against 300 KB immediately
        const preValidationErr = validateAttachmentFileClient(rawFile, {
          skipSizeCheck: rawFile.type.startsWith("image/"),
        });
        if (preValidationErr) {
          throw new Error(preValidationErr);
        }

        let fileToUpload = rawFile;
        if (rawFile.type.startsWith("image/")) {
          setState("compressing");
          fileToUpload = await optimizeImageForUpload(rawFile, "submission_evidence");
          if (controller.signal.aborted) {
            throw new DOMException("Upload cancelled.", "AbortError");
          }
          const postValidationErr = validateAttachmentFileClient(fileToUpload);
          if (postValidationErr) {
            throw new Error(postValidationErr);
          }
          setSelectedFile(fileToUpload);
          setTotalBytes(fileToUpload.size);
        }

        setState("authorizing");
        const authRes = await requestB2UploadUrl({
          getIdToken,
          signal: controller.signal,
          input: {
            fileName: fileToUpload.name,
            fileSize: fileToUpload.size,
            contentType: fileToUpload.type,
            category,
            challengeId,
            dayId,
            submissionId,
          },
        });
        reservedUploadId = authRes.uploadId;
        pendingUploadIdRef.current = authRes.uploadId;

        setState("uploading");
        await uploadFileDirectToB2({
          uploadUrl: authRes.uploadUrl,
          file: fileToUpload,
          headers: authRes.requiredHeaders,
          signal: controller.signal,
          onProgress: (pct, loaded, total) => {
            setProgress(pct);
            setLoadedBytes(loaded);
            setTotalBytes(total);
          },
        });

        setState("verifying");
        const completed = await completeB2Upload({
          getIdToken,
          uploadId: authRes.uploadId,
          signal: controller.signal,
        });

        const summary = toAttachmentSummary(completed);
        pendingUploadIdRef.current = null;
        setAttachment(summary);
        setProgress(100);
        setState("completed");
        onSuccess?.(summary);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          setState("cancelled");
          setError("Upload cancelled.");
          if (reservedUploadId) {
            void deleteB2UnattachedFile({ getIdToken, fileId: reservedUploadId }).catch(() => {});
          }
        } else {
          const msg = err instanceof Error ? err.message : "File upload failed.";
          setState("failed");
          setError(msg);
          onError?.(msg);
          if (reservedUploadId) {
            // Attempt cleanup of failed/rejected reservation silently
            void deleteB2UnattachedFile({ getIdToken, fileId: reservedUploadId }).catch(() => {});
          }
        }
        pendingUploadIdRef.current = null;
      } finally {
        inFlightRef.current = false;
        abortRef.current = null;
      }
    },
    [category, challengeId, dayId, getIdToken, onError, onSuccess, revokePreview, submissionId]
  );

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const retry = useCallback(async () => {
    if (lastFileRef.current) {
      await startUpload(lastFileRef.current);
    }
  }, [startUpload]);

  const remove = useCallback(async () => {
    abortRef.current?.abort();
    const fileIdToDelete = attachment?.fileId ?? pendingUploadIdRef.current;
    if (fileIdToDelete) {
      try {
        await deleteB2UnattachedFile({ getIdToken, fileId: fileIdToDelete });
      } catch {
        // Non-fatal if already expired/cleaned
      }
    }
    pendingUploadIdRef.current = null;
    lastFileRef.current = null;
    setPreviewUrl((prev) => {
      revokePreview(prev);
      return null;
    });
    setSelectedFile(null);
    setAttachment(null);
    setError(null);
    setProgress(0);
    setLoadedBytes(0);
    setTotalBytes(0);
    setState("idle");
  }, [attachment?.fileId, getIdToken, revokePreview]);

  return {
    state,
    progress,
    loadedBytes,
    totalBytes,
    error,
    selectedFile,
    previewUrl,
    attachment,
    isBusy:
      state === "validating" ||
      state === "compressing" ||
      state === "authorizing" ||
      state === "uploading" ||
      state === "verifying",
    startUpload,
    cancel,
    retry,
    remove,
  };
}
