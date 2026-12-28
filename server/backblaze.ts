import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ServiceUnavailableError } from "../worker/lib/errors";

export interface BackblazeConfig {
  keyId: string;
  applicationKey: string;
  bucketName: string;
  endpoint: string;
  region: string;
}

let cachedClient: S3Client | null = null;
let cachedSignature = "";

export function isBackblazeConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(
    env.B2_KEY_ID?.trim() &&
      env.B2_APPLICATION_KEY?.trim() &&
      env.B2_BUCKET_NAME?.trim() &&
      env.B2_ENDPOINT?.trim() &&
      env.B2_REGION?.trim()
  );
}

export function getBackblazeConfig(env: NodeJS.ProcessEnv = process.env): BackblazeConfig {
  const keyId = env.B2_KEY_ID?.trim() || "";
  const applicationKey = env.B2_APPLICATION_KEY?.trim() || "";
  const bucketName = env.B2_BUCKET_NAME?.trim() || "";
  const rawEndpoint = env.B2_ENDPOINT?.trim() || "";
  const region = env.B2_REGION?.trim() || "";

  const missing: string[] = [];
  if (!keyId) missing.push("B2_KEY_ID");
  if (!applicationKey) missing.push("B2_APPLICATION_KEY");
  if (!bucketName) missing.push("B2_BUCKET_NAME");
  if (!rawEndpoint) missing.push("B2_ENDPOINT");
  if (!region) missing.push("B2_REGION");

  if (missing.length > 0) {
    throw new ServiceUnavailableError(
      "B2_UNCONFIGURED",
      `Backblaze B2 storage is not configured. Missing: ${missing.join(", ")}.`
    );
  }

  const endpoint = rawEndpoint.startsWith("http") ? rawEndpoint : `https://${rawEndpoint}`;

  return {
    keyId,
    applicationKey,
    bucketName,
    endpoint,
    region,
  };
}

export function getBackblazeClient(config: BackblazeConfig): S3Client {
  const sig = `${config.endpoint}|${config.region}|${config.keyId}|${config.bucketName}`;
  if (cachedClient && cachedSignature === sig) {
    return cachedClient;
  }

  cachedClient = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.keyId,
      secretAccessKey: config.applicationKey,
    },
    forcePathStyle: true,
    maxAttempts: 2,
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  cachedSignature = sig;
  return cachedClient;
}

export async function createPresignedUploadUrl(params: {
  config: BackblazeConfig;
  objectKey: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds: number;
}): Promise<string> {
  const client = getBackblazeClient(params.config);
  const command = new PutObjectCommand({
    Bucket: params.config.bucketName,
    Key: params.objectKey,
    ContentType: params.contentType,
    ContentLength: params.contentLength,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds,
    signableHeaders: new Set(["content-type"]),
  });
}

export async function createPresignedDownloadUrl(params: {
  config: BackblazeConfig;
  objectKey: string;
  contentType: string;
  contentDisposition: string;
  expiresInSeconds: number;
}): Promise<string> {
  const client = getBackblazeClient(params.config);
  const command = new GetObjectCommand({
    Bucket: params.config.bucketName,
    Key: params.objectKey,
    ResponseContentType: params.contentType,
    ResponseContentDisposition: params.contentDisposition,
  });

  return getSignedUrl(client, command, {
    expiresIn: params.expiresInSeconds,
  });
}

export interface StoredObjectHead {
  exists: boolean;
  contentLength: number;
  contentType: string;
  etag: string | null;
}

export async function headBackblazeObject(
  config: BackblazeConfig,
  objectKey: string
): Promise<StoredObjectHead> {
  const client = getBackblazeClient(config);
  try {
    const res = await client.send(
      new HeadObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
      }),
      { abortSignal: AbortSignal.timeout(8000) }
    );
    return {
      exists: true,
      contentLength: Number(res.ContentLength ?? 0),
      contentType: String(res.ContentType ?? ""),
      etag: res.ETag ?? null,
    };
  } catch (err) {
    const name = err && typeof err === "object" && "name" in err ? String((err as { name?: unknown }).name) : "";
    const status =
      err && typeof err === "object" && "$metadata" in err
        ? Number((err as { $metadata?: { httpStatusCode?: unknown } }).$metadata?.httpStatusCode ?? 0)
        : 0;
    if (name === "NotFound" || name === "NoSuchKey" || status === 404) {
      return { exists: false, contentLength: 0, contentType: "", etag: null };
    }
    throw err;
  }
}

/**
 * Reads only the first 32 bytes via Range header to validate file magic bytes
 * without pulling the entire object through the serverless function.
 */
export async function readObjectHeaderBytes(
  config: BackblazeConfig,
  objectKey: string,
  byteCount = 32
): Promise<Uint8Array> {
  const client = getBackblazeClient(config);
  const res = await client.send(
    new GetObjectCommand({
      Bucket: config.bucketName,
      Key: objectKey,
      Range: `bytes=0-${Math.max(15, byteCount - 1)}`,
    }),
    { abortSignal: AbortSignal.timeout(8000) }
  );

  if (!res.Body) {
    return new Uint8Array(0);
  }
  const bytes = await res.Body.transformToByteArray();
  return bytes;
}

export async function deleteBackblazeObject(
  config: BackblazeConfig,
  objectKey: string
): Promise<void> {
  const client = getBackblazeClient(config);
  try {
    await client.send(
      new DeleteObjectCommand({
        Bucket: config.bucketName,
        Key: objectKey,
      }),
      { abortSignal: AbortSignal.timeout(8000) }
    );
  } catch (err) {
    const status =
      err && typeof err === "object" && "$metadata" in err
        ? Number((err as { $metadata?: { httpStatusCode?: unknown } }).$metadata?.httpStatusCode ?? 0)
        : 0;
    if (status === 404) return;
    throw err;
  }
}
