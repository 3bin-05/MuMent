import { describe, expect, it } from "vitest";
import {
  handleStorageCompleteUpload,
  handleStorageDeleteFile,
  handleStorageDownloadUrl,
  handleStorageUploadUrl,
} from "../../server/storage-handlers";
import { errorResponse } from "../../worker/lib/errors";

async function callHandler(
  fn: (req: Request, reqId: string, env: NodeJS.ProcessEnv) => Promise<Response>,
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
  env: NodeJS.ProcessEnv = {}
): Promise<Response> {
  try {
    return await fn(
      new Request("http://localhost/api/storage/test", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
      }),
      "test-req-id",
      env
    );
  } catch (err) {
    return errorResponse(err, "test-req-id");
  }
}

describe("Backblaze B2 storage endpoints (fail-closed auth & config checks)", () => {
  it("rejects unauthenticated requests with 401 across all storage endpoints", async () => {
    const reqs = [
      callHandler(handleStorageUploadUrl, {
        fileName: "proof.pdf",
        fileSize: 1024,
        contentType: "application/pdf",
      }),
      callHandler(handleStorageCompleteUpload, { uploadId: "12345678-1234-1234-1234-1234567890ab" }),
      callHandler(handleStorageDownloadUrl, { fileId: "12345678-1234-1234-1234-1234567890ab" }),
      callHandler(
        (req, id, env) => handleStorageDeleteFile(req, id, undefined, env),
        { fileId: "12345678-1234-1234-1234-1234567890ab" }
      ),
    ];

    for (const p of reqs) {
      const res = await p;
      expect(res.status).toBe(401);
      const body = (await res.json()) as { error: { code: string } };
      expect(body.error.code).toBe("AUTH_REQUIRED");
    }
  });

  it("reports missing Firebase Admin config clearly (503) without leaking secrets", async () => {
    const res = await callHandler(
      handleStorageUploadUrl,
      { fileName: "proof.pdf", fileSize: 1024, contentType: "application/pdf" },
      { Authorization: "Bearer fake.jwt.token" },
      {
        B2_KEY_ID: "test-key-id",
        B2_APPLICATION_KEY: "super-secret-b2-app-key",
        B2_BUCKET_NAME: "ument-test",
        B2_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
        B2_REGION: "us-west-004",
      }
    );

    expect(res.status).toBe(503);
    const text = await res.text();
    expect(text).not.toContain("super-secret-b2-app-key");
    expect(text).toContain("FIREBASE_ADMIN_UNCONFIGURED");
  });
});
