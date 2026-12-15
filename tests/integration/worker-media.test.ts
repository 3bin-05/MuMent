import { describe, expect, it } from "vitest";
import { handleApiRequest } from "@worker/index";
import type { Env } from "@worker/types";

const BASE_ENV: Env = {
  ENVIRONMENT: "test",
  APP_ORIGIN: "http://localhost:5173",
  FIREBASE_PROJECT_ID: "ument-test-project",
  CLOUDINARY_CLOUD_NAME: "demo-cloud",
  CLOUDINARY_API_KEY: "1234567890",
  CLOUDINARY_API_SECRET: "super-secret-do-not-leak",
};

describe("Cloudflare Worker media & health endpoints", () => {
  it("reports degraded status on /api/health when Firebase or Cloudinary config is missing", async () => {
    const res = await handleApiRequest(new Request("http://localhost/api/health"), {
      ENVIRONMENT: "test",
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; services: Record<string, string> };
    expect(body.status).toBe("degraded");
    expect(body.services.worker).toBe("operational");
    expect(body.services.firebaseProject).toBe("unconfigured");
    expect(body.services.cloudinarySigning).toBe("unconfigured");
  });

  it("reports operational status on /api/health when Firebase & Cloudinary are configured and never leaks secrets", async () => {
    const res = await handleApiRequest(new Request("http://localhost/api/health"), BASE_ENV);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain("super-secret-do-not-leak");
    const body = JSON.parse(text) as { status: string; services: Record<string, string> };
    expect(body.status).toBe("operational");
    expect(body.services.firebaseProject).toBe("configured");
    expect(body.services.cloudinarySigning).toBe("configured");
  });

  it("fails closed (401) on unauthenticated /api/media/* requests", async () => {
    const endpoints = [
      { path: "/api/media/sign-upload", method: "POST" },
      { path: "/api/media/confirm-upload", method: "POST" },
      { path: "/api/media/authorize-download", method: "POST" },
      { path: "/api/media/ev-12345678", method: "DELETE" },
    ];

    for (const ep of endpoints) {
      const res = await handleApiRequest(
        new Request(`http://localhost${ep.path}`, {
          method: ep.method,
          headers: { "Content-Type": "application/json" },
          body: ep.method === "POST" ? JSON.stringify({}) : undefined,
        }),
        BASE_ENV
      );
      expect(res.status).toBe(401);
    }
  });

  it("rejects forged or malformed Firebase bearer tokens on /api/media/sign-upload", async () => {
    const res = await handleApiRequest(
      new Request("http://localhost/api/media/sign-upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer header.forged-payload.bad-sig",
        },
        body: JSON.stringify({
          purpose: "submission_evidence",
          mimeType: "image/png",
          fileSize: 120000,
          originalFilename: "proof.png",
        }),
      }),
      BASE_ENV
    );
    expect(res.status).toBe(401);
  });

  it("returns 404 JSON error on unknown API routes", async () => {
    const res = await handleApiRequest(
      new Request("http://localhost/api/non-existent-legacy-route"),
      BASE_ENV
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as { error: { code: string } };
    expect(body.error.code).toBe("NOT_FOUND");
  });
});
