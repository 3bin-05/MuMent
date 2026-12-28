import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Download, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export interface LazyPdfViewerProps {
  url: string;
  fileName: string;
  onDownload: () => void;
  onExpired?: () => void;
}

/**
 * Lazy-loaded, canvas-based PDF.js viewer for untrusted student PDF attachments.
 * Disables JavaScript evaluation (`isEvalSupported: false`) and renders strictly to canvas
 * without executing embedded scripts or plugins.
 */
export function LazyPdfViewer({ url, fileName, onDownload, onExpired }: LazyPdfViewerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<import("pdfjs-dist").PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState(1);
  const [numPages, setNumPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let activeTask: import("pdfjs-dist").PDFDocumentLoadingTask | null = null;
    let loadedDoc: import("pdfjs-dist").PDFDocumentProxy | null = null;

    setLoading(true);
    setError(null);
    setPageNum(1);
    setNumPages(0);
    setPdfDoc(null);

    void (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        const workerModule = await import("pdfjs-dist/build/pdf.worker.mjs?url");
        if (!pdfjs.GlobalWorkerOptions.workerSrc) {
          pdfjs.GlobalWorkerOptions.workerSrc = workerModule.default;
        }

        activeTask = pdfjs.getDocument({
          url,
          disableAutoFetch: true,
        });

        const doc = await activeTask.promise;
        if (cancelled) {
          void activeTask.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setNumPages(doc.numPages);
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : "Could not load PDF preview.";
        setError(
          msg.includes("403") || msg.toLowerCase().includes("expired")
            ? "Preview link expired. Refresh to generate a new secure link."
            : "Unable to render PDF preview in browser. You can still download the file securely."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.cleanup();
      }
      if (activeTask) {
        void activeTask.destroy();
      }
    };
  }, [url]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!pdfDoc || !canvas) return;
    let cancelled = false;
    let renderTask: import("pdfjs-dist").RenderTask | null = null;

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pageNum);
        if (cancelled) return;
        const baseViewport = page.getViewport({ scale: 1 });
        const maxWidth = 820;
        const scale = Math.min(1.6, maxWidth / Math.max(1, baseViewport.width));
        const viewport = page.getViewport({ scale });

        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        renderTask = page.render({ canvas, canvasContext: ctx, viewport });
        await renderTask.promise;
      } catch {
        // Ignore cancelled renders on rapid page switches
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pageNum, pdfDoc]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] px-3 py-2 text-xs">
        <span className="truncate font-medium text-[#181322]">{fileName}</span>
        <div className="flex items-center gap-2">
          {numPages > 1 && (
            <div className="flex items-center gap-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2"
                disabled={pageNum <= 1}
                onClick={() => setPageNum((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
              <span className="px-1.5 font-mono text-[11px] tabular-nums text-[#4A4358]">
                {pageNum} / {numPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 px-2"
                disabled={pageNum >= numPages}
                onClick={() => setPageNum((p) => Math.min(numPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </div>
          )}
          <Button type="button" variant="outline" size="sm" className="h-7" onClick={onDownload}>
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Download
          </Button>
        </div>
      </div>

      {loading ? (
        <div className="flex h-64 flex-col items-center justify-center gap-2 rounded-lg border border-[#E7E0F0] bg-[#FAF8FE] text-xs text-[#625B70]">
          <Loader2 className="h-5 w-5 animate-spin text-[#6D28D9]" aria-hidden="true" />
          Rendering secure PDF preview...
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-6 text-center text-xs text-[#B45309]">
          <p>{error}</p>
          <div className="flex gap-2">
            {onExpired && (
              <Button type="button" variant="outline" size="sm" onClick={onExpired}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Refresh link
              </Button>
            )}
            <Button type="button" size="sm" onClick={onDownload}>
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              Download PDF
            </Button>
          </div>
        </div>
      ) : (
        <div className="max-h-[70vh] overflow-auto rounded-lg border border-[#E7E0F0] bg-[#F4F3F7] p-3">
          <canvas ref={canvasRef} className="mx-auto block max-w-full rounded bg-white shadow-sm" />
        </div>
      )}
    </div>
  );
}
