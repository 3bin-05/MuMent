import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "../worker/index";
import { errorResponse, jsonResponse } from "../worker/lib/errors";
import { logOperation } from "../worker/lib/logger";
import type { Env } from "../worker/types";
import { isBackblazeConfigured } from "../server/backblaze";
import { isFirebaseAdminConfigured } from "../server/firebase-admin";
import {
  handleStorageCompleteUpload,
  handleStorageDeleteFile,
  handleStorageDownloadUrl,
  handleStorageUploadUrl,
} from "../server/storage-handlers";

async function readNodeRequestBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return undefined;

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const host = req.headers.host || "localhost";
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0]?.trim() || "https";
  const parsedUrl = new URL(req.url || "/api/health", `${proto}://${host}`);

  const rewrittenPath = parsedUrl.searchParams.get("__path");
  if (rewrittenPath !== null) {
    parsedUrl.pathname = `/api/${rewrittenPath.replace(/^\/+/, "")}`;
    parsedUrl.searchParams.delete("__path");
  }

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, value);
    }
  }

  const bodyBuffer = await readNodeRequestBody(req);
  const webRequest = new Request(parsedUrl.toString(), {
    method: req.method || "GET",
    headers,
    body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
  });

  const path = parsedUrl.pathname;
  const method = (req.method || "GET").toUpperCase();
  let webResponse: Response;

  // Handle Backblaze B2 + Firebase Admin storage routes directly in Node.js serverless runtime
  if (path.startsWith("/api/storage/")) {
    const startMs = Date.now();
    const requestId = crypto.randomUUID();
    let operation = "storage_unknown";

    try {
      if (path === "/api/storage/upload-url" && method === "POST") {
        operation = "storage_upload_url";
        webResponse = await handleStorageUploadUrl(webRequest, requestId, process.env);
      } else if (path === "/api/storage/complete-upload" && method === "POST") {
        operation = "storage_complete_upload";
        webResponse = await handleStorageCompleteUpload(webRequest, requestId, process.env);
      } else if (path === "/api/storage/download-url" && method === "POST") {
        operation = "storage_download_url";
        webResponse = await handleStorageDownloadUrl(webRequest, requestId, process.env);
      } else if (path === "/api/storage/delete-file" && method === "POST") {
        operation = "storage_delete_file";
        webResponse = await handleStorageDeleteFile(webRequest, requestId, undefined, process.env);
      } else if (method === "DELETE") {
        operation = "storage_delete_file";
        const fileId = decodeURIComponent(path.slice("/api/storage/".length));
        webResponse = await handleStorageDeleteFile(webRequest, requestId, fileId, process.env);
      } else {
        webResponse = jsonResponse(
          { error: { code: "NOT_FOUND", message: "Storage endpoint not found." } },
          404,
          requestId
        );
      }
    } catch (err) {
      webResponse = errorResponse(err, requestId);
    } finally {
      if ((process.env.ENVIRONMENT || process.env.VERCEL_ENV) !== "test") {
        logOperation({
          request_id: requestId,
          endpoint: path,
          method,
          status: webResponse!.status,
          duration_ms: Date.now() - startMs,
          operation,
        });
      }
    }
  } else {
    const env: Env = {
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
      CLOUDINARY_CLOUD_NAME:
        process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
      CLOUDINARY_UPLOAD_PRESET: process.env.CLOUDINARY_UPLOAD_PRESET,
      ENVIRONMENT: process.env.ENVIRONMENT || process.env.VERCEL_ENV || "production",
      APP_ORIGIN: process.env.APP_ORIGIN || process.env.VITE_APP_ORIGIN,
    };

    webResponse = await handleApiRequest(webRequest, env);

    // Enrich /api/health with non-secret Backblaze B2 & Firebase Admin status
    if (path === "/api/health" && method === "GET" && webResponse.ok) {
      try {
        const body = (await webResponse.json()) as {
          status: string;
          services: Record<string, string>;
          serverTimeIso: string;
        };
        body.services.firebaseAdmin = isFirebaseAdminConfigured(process.env)
          ? "configured"
          : "unconfigured";
        body.services.backblazeB2 = isBackblazeConfigured(process.env)
          ? "configured"
          : "unconfigured";
        webResponse = jsonResponse(body, 200);
      } catch {
        // Keep original response if JSON parse fails
      }
    }
  }

  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });

  const responseBytes = Buffer.from(await webResponse.arrayBuffer());
  res.end(responseBytes);
}
