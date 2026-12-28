export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly correlationId: string | null;
  readonly details: Record<string, unknown> | null;

  constructor(
    status: number,
    code: string,
    message: string,
    correlationId: string | null = null,
    details: Record<string, unknown> | null = null
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.correlationId = correlationId;
    this.details = details;
  }
}

let serverClockOffsetMs = 0;

export function getServerClockOffsetMs(): number {
  return serverClockOffsetMs;
}

export function getServerNowMs(): number {
  return Date.now() + serverClockOffsetMs;
}

export interface ApiFetchOptions extends RequestInit {
  getToken?: () => Promise<string | null>;
  onAuthFailure?: () => void;
}

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { getToken, onAuthFailure, headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);

  if (!headers.has("Content-Type") && rest.body && !(rest.body instanceof ArrayBuffer)) {
    headers.set("Content-Type", "application/json");
  }

  if (getToken) {
    const token = await getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }
  }

  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      headers,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiClientError(
      0,
      "NETWORK_UNAVAILABLE",
      "Unable to reach µMENT servers. Check your internet connection; your unsent draft is preserved."
    );
  }

  const contentType = response.headers.get("Content-Type") || "";
  const isJson = contentType.includes("application/json");
  const payload = isJson ? await response.json().catch(() => null) : null;

  if (payload && typeof payload === "object" && "serverTimeMs" in payload) {
    const serverMs = Number((payload as { serverTimeMs: unknown }).serverTimeMs);
    if (Number.isFinite(serverMs)) {
      serverClockOffsetMs = serverMs - Date.now();
    }
  }

  if (!response.ok) {
    const errObj =
      payload && typeof payload === "object" && "error" in payload
        ? (payload as {
            error?: {
              code?: string;
              message?: string;
              correlationId?: string;
              details?: Record<string, unknown>;
            };
          }).error
        : undefined;

    if (response.status === 401 || response.status === 403) {
      onAuthFailure?.();
    }

    throw new ApiClientError(
      response.status,
      errObj?.code || `HTTP_${response.status}`,
      errObj?.message || `Request failed (HTTP ${response.status}). Please try again.`,
      errObj?.correlationId ?? response.headers.get("X-Correlation-Id"),
      errObj?.details ?? null
    );
  }

  return payload as T;
}
