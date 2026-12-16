import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "../worker/index";
import type { Env } from "../worker/types";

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

  const webResponse = await handleApiRequest(webRequest, env);
  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });

  const responseBytes = Buffer.from(await webResponse.arrayBuffer());
  res.end(responseBytes);
}
