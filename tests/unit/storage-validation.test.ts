import { describe, expect, it } from "vitest";
import {
  buildContentDisposition,
  buildServerObjectKey,
  sanitizeOriginalFileName,
  validateExtensionMatchesMime,
  verifyMagicBytes,
} from "../../server/validation";
import { validateAttachmentFileClient } from "@/services/storageService";

describe("Backblaze B2 storage validation & security", () => {
  it("sanitizes path traversal and unsafe filename characters", () => {
    expect(sanitizeOriginalFileName("../../etc/passwd.pdf")).toBe("passwd.pdf");
    expect(sanitizeOriginalFileName('bad"name<>:*.png')).toBe("bad_name_.png");
  });

  it("validates matching MIME types and extensions and rejects executables", () => {
    expect(validateExtensionMatchesMime("proof.pdf", "application/pdf")).toBe("pdf");
    expect(validateExtensionMatchesMime("shot.JPEG", "image/jpeg")).toBe("jpg");
    expect(validateExtensionMatchesMime("shot.webp", "image/webp")).toBe("webp");
    expect(() => validateExtensionMatchesMime("malware.exe", "application/pdf")).toThrow();
    expect(() => validateExtensionMatchesMime("spoof.png", "application/pdf")).toThrow();
    expect(() => validateExtensionMatchesMime("noext", "image/png")).toThrow();
  });

  it("builds PII-free, server-controlled object keys", () => {
    expect(
      buildServerObjectKey({
        category: "daily-task",
        ownerUid: "uid-123",
        challengeId: "audere-26",
        submissionId: "audere-26_uid-123_day_01",
        uploadId: "up-abc",
        canonicalExt: "pdf",
      })
    ).toBe("submissions/uid-123/audere-26/audere-26_uid-123_day_01/up-abc.pdf");

    expect(
      buildServerObjectKey({
        category: "certificate",
        ownerUid: "uid-123",
        challengeId: "audere-26",
        submissionId: "unused",
        uploadId: "cert-1",
        canonicalExt: "pdf",
      })
    ).toBe("certificates/uid-123/cert-1.pdf");

    expect(
      buildServerObjectKey({
        category: "resource",
        ownerUid: "admin-1",
        challengeId: "audere-26",
        submissionId: "unused",
        resourceId: "guide-2026",
        uploadId: "res-1",
        canonicalExt: "pdf",
      })
    ).toBe("resources/guide-2026/res-1.pdf");
  });

  it("verifies actual magic bytes and rejects disguised files", () => {
    const pdf = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const webp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);
    const exeMz = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);

    expect(verifyMagicBytes(pdf, "application/pdf")).toBe(true);
    expect(verifyMagicBytes(jpeg, "image/jpeg")).toBe(true);
    expect(verifyMagicBytes(png, "image/png")).toBe(true);
    expect(verifyMagicBytes(webp, "image/webp")).toBe(true);

    expect(verifyMagicBytes(exeMz, "application/pdf")).toBe(false);
    expect(verifyMagicBytes(exeMz, "image/png")).toBe(false);
    expect(verifyMagicBytes(png, "image/jpeg")).toBe(false);
    expect(verifyMagicBytes(pdf, "image/webp")).toBe(false);
  });

  it("builds safe Content-Disposition headers", () => {
    const header = buildContentDisposition("attachment", 'my "proof".pdf');
    expect(header).toContain('attachment; filename="my _proof_.pdf"');
    expect(header).toContain("filename*=UTF-8''");
  });

  it("enforces client-side upload size and type limits (300 KB max)", () => {
    const okPdf = new File([new Uint8Array(1024)], "task.pdf", { type: "application/pdf" });
    expect(validateAttachmentFileClient(okPdf)).toBeNull();

    const bigPdf = new File([new Uint8Array(350 * 1024)], "huge.pdf", {
      type: "application/pdf",
    });
    expect(validateAttachmentFileClient(bigPdf)).toMatch(/300 KB/i);

    const bigImg = new File([new Uint8Array(350 * 1024)], "huge.png", {
      type: "image/png",
    });
    expect(validateAttachmentFileClient(bigImg)).toMatch(/300 KB/i);
    expect(validateAttachmentFileClient(bigImg, { skipSizeCheck: true })).toBeNull();

    const exe = new File([new Uint8Array(128)], "run.exe", {
      type: "application/octet-stream",
    });
    expect(validateAttachmentFileClient(exe)).toMatch(/Unsupported/i);
  });
});
