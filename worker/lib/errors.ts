export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export class BadRequestError extends ApiError {
  constructor(message = "Invalid request", details?: Record<string, unknown>) {
    super(400, "BAD_REQUEST", message, details);
  }
}

export class UnauthorizedError extends ApiError {
  constructor(code = "AUTH_REQUIRED", message = "Authentication required") {
    super(401, code, message);
  }
}

export class ForbiddenError extends ApiError {
  constructor(code = "FORBIDDEN", message = "Permission denied") {
    super(403, code, message);
  }
}

export class NotFoundError extends ApiError {
  constructor(message = "Requested resource was not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class ConflictError extends ApiError {
  constructor(code = "CONFLICT", message = "Conflicting or duplicate state", details?: Record<string, unknown>) {
    super(409, code, message, details);
  }
}

export class PayloadTooLargeError extends ApiError {
  constructor(message = "File or request payload exceeds permitted size") {
    super(413, "PAYLOAD_TOO_LARGE", message);
  }
}

export class BusinessRuleError extends ApiError {
  constructor(code = "BUSINESS_RULE_FAILED", message = "Business rule validation failed", details?: Record<string, unknown>) {
    super(422, code, message, details);
  }
}

export class RateLimitError extends ApiError {
  readonly retryAfterSeconds: number;
  constructor(retryAfterSeconds = 60) {
    super(429, "RATE_LIMITED", "Too many requests. Please wait and try again.", {
      retryAfterSeconds,
    });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class ServiceUnavailableError extends ApiError {
  constructor(code = "SERVICE_UNAVAILABLE", message = "A required service is temporarily unavailable.") {
    super(503, code, message);
  }
}

export function errorResponse(err: unknown, requestId: string): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    "X-Correlation-Id": requestId,
  });

  if (err instanceof ApiError) {
    if (err instanceof RateLimitError) {
      headers.set("Retry-After", String(err.retryAfterSeconds));
    }
    return new Response(
      JSON.stringify({
        error: {
          code: err.code,
          message: err.message,
          details: err.details ?? null,
          correlationId: requestId,
        },
      }),
      { status: err.status, headers }
    );
  }

  return new Response(
    JSON.stringify({
      error: {
        code: "INTERNAL_ERROR",
        message: "An unexpected server error occurred. Please try again.",
        correlationId: requestId,
      },
    }),
    { status: 500, headers }
  );
}

export function jsonResponse(
  data: unknown,
  status = 200,
  requestId?: string,
  extraHeaders?: Record<string, string>
): Response {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, private",
    ...extraHeaders,
  });
  if (requestId) {
    headers.set("X-Correlation-Id", requestId);
  }
  return new Response(JSON.stringify(data), { status, headers });
}
