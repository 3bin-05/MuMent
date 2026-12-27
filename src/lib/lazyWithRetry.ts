import { lazy, type ComponentType } from "react";

const CHUNK_RELOAD_STORAGE_KEY = "ument_chunk_reload_attempted";

export function isChunkLoadError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("failed to fetch dynamically imported module") ||
    msg.includes("error loading dynamically imported module") ||
    msg.includes("loading chunk") ||
    msg.includes("loading css chunk") ||
    msg.includes("importing a module script failed") ||
    msg.includes("dynamically imported module")
  );
}

/**
 * Wraps React.lazy() with single-shot recovery when a cached deployment HTML
 * references an outdated hashed chunk URL after a new Vercel deployment.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      const module = await factory();
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(CHUNK_RELOAD_STORAGE_KEY);
      }
      return module;
    } catch (error) {
      if (typeof window !== "undefined" && isChunkLoadError(error)) {
        const alreadyRetried = window.sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) === "1";
        if (!alreadyRetried) {
          window.sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, "1");
          window.location.reload();
          // Return a never-resolving promise so React doesn't flash an error before reload
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw error;
    }
  });
}
