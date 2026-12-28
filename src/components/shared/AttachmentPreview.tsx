import { Suspense, useCallback, useState } from "react";
import { toast } from "sonner";
import { Download, Eye, FileText, Image as ImageIcon, Loader2, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { authorizePrivateEvidenceDownload } from "@/services/cloudinary.service";
import { formatFileSize, requestB2DownloadUrl } from "@/services/storageService";

const LazyPdfViewer = lazyWithRetry(() =>
  import("@/components/shared/LazyPdfViewer").then((m) => ({ default: m.LazyPdfViewer }))
);

export interface UnifiedAttachmentItem {
  id: string;
  provider?: "backblaze-b2" | "cloudinary";
  originalFilename: string;
  contentType?: string;
  format?: string;
  bytes: number;
}

interface AttachmentPreviewProps {
  item: UnifiedAttachmentItem;
  getAccessToken: () => Promise<string | null>;
}

/**
 * Unified lazy preview & download component supporting both Backblaze B2 private objects
 * and legacy Cloudinary authenticated evidence. Never auto-fetches full files until requested.
 */
export function AttachmentPreview({ item, getAccessToken }: AttachmentPreviewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [loadingUrl, setLoadingUrl] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [signedExpiresAt, setSignedExpiresAt] = useState<number>(0);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const isB2 = item.provider === "backblaze-b2";
  const isPdf =
    item.contentType === "application/pdf" ||
    item.format?.toLowerCase() === "pdf" ||
    item.originalFilename.toLowerCase().endsWith(".pdf");

  const fetchSignedUrl = useCallback(
    async (disposition: "inline" | "attachment"): Promise<string> => {
      if (isB2) {
        const res = await requestB2DownloadUrl({
          getIdToken: getAccessToken,
          fileId: item.id,
          disposition,
        });
        if (disposition === "inline") {
          setSignedUrl(res.downloadUrl);
          setSignedExpiresAt(res.expiresAt);
        }
        return res.downloadUrl;
      }

      const res = await authorizePrivateEvidenceDownload({
        getIdToken: getAccessToken,
        evidenceId: item.id,
      });
      if (disposition === "inline") {
        setSignedUrl(res.downloadUrl);
        setSignedExpiresAt(res.expiresAt);
      }
      return res.downloadUrl;
    },
    [getAccessToken, isB2, item.id]
  );

  const handleOpenPreview = async () => {
    setModalOpen(true);
    setPreviewError(null);
    // Reuse signed URL only while it still has >30s remaining
    if (signedUrl && signedExpiresAt > Date.now() + 30_000) {
      return;
    }
    setLoadingUrl(true);
    try {
      await fetchSignedUrl("inline");
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : "Could not authorize secure preview."
      );
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleRefreshUrl = async () => {
    setPreviewError(null);
    setLoadingUrl(true);
    try {
      await fetchSignedUrl("inline");
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Failed to refresh preview link.");
    } finally {
      setLoadingUrl(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      const url = await fetchSignedUrl("attachment");
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not authorize file download.");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E7E0F0] bg-[#FAF8FE] px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#EFE7FD] text-[#6D28D9]">
            {isPdf ? (
              <FileText className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ImageIcon className="h-4 w-4" aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[#181322]">{item.originalFilename}</p>
            <div className="flex items-center gap-1.5 text-[11px] text-[#625B70]">
              <span>{formatFileSize(item.bytes)}</span>
              <span>·</span>
              <Badge variant="purple" className="px-1.5 py-0 text-[10px]">
                {isB2 ? "Backblaze B2" : "Cloudinary"}
              </Badge>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => void handleOpenPreview()}>
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            Preview
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={downloading}
            onClick={() => void handleDownload()}
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Download
          </Button>
        </div>
      </div>

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="truncate pr-6 text-base">{item.originalFilename}</DialogTitle>
            <DialogDescription className="text-xs">
              Private attachment · {formatFileSize(item.bytes)} ·{" "}
              {isB2 ? "Backblaze B2 presigned access" : "Cloudinary signed access"}
            </DialogDescription>
          </DialogHeader>

          {loadingUrl ? (
            <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-[#625B70]">
              <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" aria-hidden="true" />
              Authorizing secure temporary link...
            </div>
          ) : previewError ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-6 text-center text-xs text-[#B91C1C]">
              <p>{previewError}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void handleRefreshUrl()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry authorization
              </Button>
            </div>
          ) : signedUrl ? (
            isPdf ? (
              <Suspense
                fallback={
                  <div className="flex h-64 flex-col items-center justify-center gap-2 text-xs text-[#625B70]">
                    <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" aria-hidden="true" />
                    Loading PDF viewer...
                  </div>
                }
              >
                <LazyPdfViewer
                  url={signedUrl}
                  fileName={item.originalFilename}
                  onDownload={() => void handleDownload()}
                  onExpired={() => void handleRefreshUrl()}
                />
              </Suspense>
            ) : (
              <div className="space-y-3">
                <div className="flex max-h-[70vh] items-center justify-center overflow-auto rounded-lg border border-[#E7E0F0] bg-[#F4F3F7] p-3">
                  <img
                    src={signedUrl}
                    alt={item.originalFilename}
                    loading="lazy"
                    onError={() =>
                      setPreviewError("Image preview expired or failed to load. Click Retry to refresh.")
                    }
                    className="max-h-[65vh] w-auto rounded object-contain"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => void handleDownload()}>
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download original
                  </Button>
                </div>
              </div>
            )
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
