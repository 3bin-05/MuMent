import { errorResponse, NotFoundError } from "@worker/lib/errors";
import { logOperation } from "@worker/lib/logger";
import {
  handleAuthorizeMediaDownload,
  handleConfirmMediaUpload,
  handleDeleteMediaAsset,
  handleSignMediaUpload,
} from "@worker/routes/media";
import { handleHealthCheck } from "@worker/routes/public";
import type { Env, RequestContext } from "@worker/types";

/**
 * Minimal trusted Cloudflare Worker for µMENT:
 * - Static frontend assets & public pages are served from Cloudflare CDN without invoking Worker CPU.
 * - Worker handles ONLY Firebase ID-token-verified Cloudinary signing/private download authorization & /api/health.
 */
export async function handleApiRequest(request: Request, env: Env): Promise<Response> {
  const startMs = Date.now();
  const requestId = crypto.randomUUID();
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  let status = 500;
  let operation = "unhandled";

  try {
    const ctx: RequestContext = {
      requestId,
      env,
      nowMs: Date.now(),
    };

    let response: Response;

    if (path === "/api/health" && method === "GET") {
      operation = "health_check";
      response = await handleHealthCheck(ctx);
    } else if (path === "/api/media/sign-upload" && method === "POST") {
      operation = "media_sign_upload";
      response = await handleSignMediaUpload(request, ctx);
    } else if (path === "/api/media/confirm-upload" && method === "POST") {
      operation = "media_confirm_upload";
      response = await handleConfirmMediaUpload(request, ctx);
    } else if (path === "/api/media/authorize-download" && method === "POST") {
      operation = "media_authorize_download";
      response = await handleAuthorizeMediaDownload(request, ctx);
    } else if (path.startsWith("/api/media/") && method === "DELETE") {
      operation = "media_delete";
      const evidenceId = decodeURIComponent(path.slice("/api/media/".length));
      response = await handleDeleteMediaAsset(request, ctx, evidenceId);
    } else {
      operation = "api_not_found";
      throw new NotFoundError("API endpoint not found.");
    }

    status = response.status;
    return response;
  } catch (err) {
    const errRes = errorResponse(err, requestId);
    status = errRes.status;
    return errRes;
  } finally {
    if (env.ENVIRONMENT !== "test") {
      logOperation({
        request_id: requestId,
        endpoint: path,
        method,
        status,
        duration_ms: Date.now() - startMs,
        operation,
      });
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
