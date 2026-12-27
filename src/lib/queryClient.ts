import { QueryClient } from "@tanstack/react-query";
import { QUERY_GC_TIMES } from "@/lib/queryKeys";

const NON_RETRYABLE_CODES = new Set([
  "permission-denied",
  "unauthenticated",
  "invalid-argument",
  "failed-precondition",
  "not-found",
  "already-exists",
  "out-of-range",
  "unimplemented",
  "data-loss",
]);

function getErrorCode(error: unknown): string {
  if (!error || typeof error !== "object") return "";
  if ("code" in error && typeof (error as { code?: unknown }).code === "string") {
    return (error as { code: string }).code;
  }
  return "";
}

function getHttpStatus(error: unknown): number | null {
  if (!error || typeof error !== "object") return null;
  if ("status" in error && typeof (error as { status?: unknown }).status === "number") {
    return (error as { status: number }).status;
  }
  return null;
}

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;

  const code = getErrorCode(error);
  if (code && NON_RETRYABLE_CODES.has(code)) {
    return false;
  }

  const status = getHttpStatus(error);
  if (status !== null && status >= 400 && status < 500 && status !== 429) {
    return false;
  }

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (
      msg.includes("permission") ||
      msg.includes("missing or insufficient") ||
      msg.includes("not found") ||
      msg.includes("not initialized") ||
      msg.includes("unauthorized")
    ) {
      return false;
    }
  }

  return true;
}

export function queryRetryDelay(attemptIndex: number): number {
  return Math.min(1000 * 2 ** attemptIndex, 8000);
}

export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        gcTime: QUERY_GC_TIMES.DEFAULT,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
        refetchOnMount: true,
        retry: shouldRetryQuery,
        retryDelay: queryRetryDelay,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

/**
 * Cancels pending user-scoped requests and clears cached private data on logout
 * or role/account transitions so another user on the same browser never sees stale data.
 */
export async function resetUserQueryCache(queryClient: QueryClient): Promise<void> {
  try {
    await queryClient.cancelQueries();
  } catch {
    // Ignore cancellation errors during teardown
  }
  queryClient.clear();
}
