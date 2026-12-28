import { useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { FileUploadState } from "@/hooks/useFileUpload";
import { formatFileSize } from "@/services/storageService";
import type { AttachmentSummary } from "@shared/types/domain";

const STATE_LABELS: Record<FileUploadState, string> = {
  idle: "Ready to upload",
  validating: "Validating file...",
  compressing: "Compressing image (WebP)...",
  authorizing: "Requesting secure upload URL...",
  uploading: "Uploading directly to Backblaze B2...",
  verifying: "Verifying uploaded file integrity...",
  completed: "Verified & ready to submit",
  failed: "Upload failed",
  cancelled: "Upload cancelled",
};

interface EvidenceDropzoneProps {
  state: FileUploadState;
  progress: number;
  loadedBytes: number;
  totalBytes: number;
  error: string | null;
  selectedFile: File | null;
  previewUrl: string | null;
  attachment: AttachmentSummary | null;
  isBusy: boolean;
  onSelectFile: (file: File) => void;
  onCancel: () => void;
  onRetry: () => void;
  onRemove: () => void;
}

export function EvidenceDropzone({
  state,
  progress,
  loadedBytes,
  totalBytes,
  error,
  selectedFile,
  previewUrl,
  attachment,
  isBusy,
  onSelectFile,
  onCancel,
  onRetry,
  onRemove,
}: EvidenceDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    if (isBusy) return;
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(file);
  };

  const isPdf = selectedFile?.type === "application/pdf" || attachment?.contentType === "application/pdf";

  return (
    <div className="space-y-3">
      {error && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#B45309]"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              {error} Supporting evidence is optional—you may still submit your activity, µLearn
              task, and LinkedIn post.
            </span>
          </div>
          {state === "failed" && selectedFile && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 shrink-0"
              onClick={onRetry}
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Retry
            </Button>
          )}
        </div>
      )}

      {state === "idle" || (!selectedFile && !attachment) ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isBusy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-7 text-center transition-colors ${
            dragging
              ? "border-[#6D28D9] bg-[#F3EEFC]"
              : "border-[#D3C6E6] bg-[#FAF8FE] hover:border-[#6D28D9]/70"
          }`}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EFE7FD] text-[#6D28D9]">
            <FileUp className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm font-medium text-[#181322]">
            Drag and drop a screenshot or PDF, or choose a file
          </p>
          <p className="mt-1 text-xs text-[#625B70]">
            JPEG, PNG, WebP (auto-compressed) or PDF — max 300 KB · Stored privately on Backblaze B2
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3.5"
            onClick={() => inputRef.current?.click()}
          >
            Select file
          </Button>
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,application/pdf"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onSelectFile(file);
              e.target.value = "";
            }}
          />
        </div>
      ) : (
        <div className="rounded-xl border border-[#E7E0F0] bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              {previewUrl && !isPdf ? (
                <img
                  src={previewUrl}
                  alt="Selected attachment preview"
                  className="h-14 w-14 shrink-0 rounded-lg border border-[#E7E0F0] object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg border border-[#E7E0F0] bg-[#EFE7FD] text-[#6D28D9]">
                  <FileText className="h-6 w-6" aria-hidden="true" />
                </div>
              )}

              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm font-semibold text-[#181322]">
                  {attachment?.fileName ?? selectedFile?.name ?? "Attachment"}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#625B70]">
                  <span className="tabular-nums">
                    {formatFileSize(attachment?.size ?? totalBytes)}
                  </span>
                  {state === "completed" ? (
                    <Badge variant="success" className="gap-1">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      {STATE_LABELS.completed}
                    </Badge>
                  ) : isBusy ? (
                    <Badge variant="purple" className="gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      {STATE_LABELS[state]}
                    </Badge>
                  ) : (
                    <Badge variant={state === "failed" ? "error" : "neutral"}>
                      {STATE_LABELS[state]}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {isBusy ? (
                <Button type="button" variant="outline" size="sm" onClick={onCancel}>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Cancel
                </Button>
              ) : (
                <>
                  {state === "failed" || state === "cancelled" ? (
                    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Retry
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onRemove}
                    aria-label="Remove attachment"
                  >
                    <Trash2 className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                    Remove
                  </Button>
                </>
              )}
            </div>
          </div>

          {state === "uploading" && (
            <div className="mt-3 space-y-1.5">
              <Progress value={progress} className="h-2 bg-[#EFEAF8]" />
              <div className="flex justify-between text-[11px] text-[#625B70] tabular-nums">
                <span>{progress}% transferred</span>
                <span>
                  {formatFileSize(loadedBytes)} / {formatFileSize(totalBytes)}
                </span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
