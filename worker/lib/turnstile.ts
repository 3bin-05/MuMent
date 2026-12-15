import { BusinessRuleError, ServiceUnavailableError } from "@worker/lib/errors";
import type { Env } from "@worker/types";

interface TurnstileVerifyResponse {
  success: boolean;
  "error-codes"?: string[];
}

/**
 * Verifies Cloudflare Turnstile response server-side when TURNSTILE_SECRET_KEY is configured.
 * In local development/test without a Turnstile secret, gracefully skips verification.
 */
export async function verifyTurnstileToken(
  token: string | undefined,
  remoteIp: string | null,
  env: Env
): Promise<void> {
  if (!env.TURNSTILE_SECRET_KEY) {
    return;
  }

  if (!token || token.trim().length === 0) {
    throw new BusinessRuleError(
      "TURNSTILE_REQUIRED",
      "Please complete the verification check before submitting."
    );
  }

  const form = new URLSearchParams();
  form.set("secret", env.TURNSTILE_SECRET_KEY);
  form.set("response", token.trim());
  if (remoteIp) {
    form.set("remoteip", remoteIp);
  }

  let res: Response;
  try {
    res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
  } catch {
    throw new ServiceUnavailableError(
      "BOT_CHECK_UNAVAILABLE",
      "Bot verification service is temporarily unreachable. Please try again."
    );
  }

  if (!res.ok) {
    throw new ServiceUnavailableError(
      "BOT_CHECK_UNAVAILABLE",
      "Bot verification service returned an error. Please try again."
    );
  }

  const data = (await res.json()) as TurnstileVerifyResponse;
  if (!data.success) {
    throw new BusinessRuleError(
      "TURNSTILE_FAILED",
      "Bot verification check failed or expired. Please refresh the check and try again."
    );
  }
}
