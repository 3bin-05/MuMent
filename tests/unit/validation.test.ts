import { describe, expect, it } from "vitest";
import {
  dailySubmissionSchema,
  hasAllRequiredHashtags,
  isValidLinkedInProfileUrl,
  isValidLinkedInUrl,
  onboardingRegistrationSchema,
  parseHashtagInput,
  profileUpdateSchema,
} from "@shared/validation/schemas";
import { escapeCsvCell, sanitizeSpreadsheetCell } from "@shared/validation/sanitize";
import { verifyFileMagicBytes } from "@worker/lib/storage";

describe("validation, URL safety, hashtag normalization, and sanitization", () => {
  it("validates exact LinkedIn hostnames and blocks lookalike/malicious URLs", () => {
    expect(isValidLinkedInUrl("https://www.linkedin.com/posts/student-123")).toBe(true);
    expect(isValidLinkedInProfileUrl("https://in.linkedin.com/in/aarav-nair")).toBe(true);
    expect(isValidLinkedInUrl("https://linkedin.com.evil.com/in/aarav")).toBe(false);
    expect(isValidLinkedInUrl("https://my-linkedin.com/posts/123")).toBe(false);
    expect(isValidLinkedInUrl("javascript:alert(1)")).toBe(false);
  });

  it("normalizes hashtags case-insensitively and checks all required tags", () => {
    const parsed = parseHashtagInput("#ument, #uLearnSBC #audere26 #Extra");
    expect(parsed).toEqual(["#ument", "#uLearnSBC", "#audere26", "#Extra"]);
    expect(hasAllRequiredHashtags(parsed, ["#uMENT", "#uLearnSBC", "#AUDERE26"])).toBe(true);
    expect(hasAllRequiredHashtags(["#uMENT", "#uLearnSBC"], ["#uMENT", "#uLearnSBC", "#AUDERE26"])).toBe(
      false
    );
  });

  it("rejects privileged role injection in onboarding & profile update schemas", () => {
    const reg = onboardingRegistrationSchema.safeParse({
      fullName: "Aarav Nair",
      department: "Computer Science & Engineering (CSE)",
      division: "A",
      muId: "aarav@mulearn",
      linkedinUrl: "https://www.linkedin.com/in/aarav",
      rulesAcknowledged: true,
      role: "admin",
    });
    expect(reg.success).toBe(false);

    const patch = profileUpdateSchema.safeParse({
      fullName: "Aarav Nair",
      role: "admin",
    });
    expect(patch.success).toBe(false);
  });

  it("requires at least one µLearn task in daily submissions", () => {
    const emptyTasks = dailySubmissionSchema.safeParse({
      activityDescription: "Worked on React components for 2 hours today.",
      linkedinPostUrl: "https://www.linkedin.com/posts/aarav_123",
      declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
      tasks: [],
    });
    expect(emptyTasks.success).toBe(false);
  });

  it("neutralizes spreadsheet formula injection in CSV and Excel cells", () => {
    expect(sanitizeSpreadsheetCell("=CMD|'/C calc'!A0")).toBe("'=CMD|'/C calc'!A0");
    expect(sanitizeSpreadsheetCell("+1+1")).toBe("'+1+1");
    expect(sanitizeSpreadsheetCell("-2+3")).toBe("'-2+3");
    expect(sanitizeSpreadsheetCell("@SUM(A1:A2)")).toBe("'@SUM(A1:A2)");
    expect(escapeCsvCell('=1+1, "test"')).toBe('"\'=1+1, ""test"""');
  });

  it("verifies file magic bytes and rejects disguised payloads", () => {
    const validPng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const validPdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj");
    const fakeHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");

    expect(verifyFileMagicBytes(validPng, "image/png")).toBe(true);
    expect(verifyFileMagicBytes(validPdf, "application/pdf")).toBe(true);
    expect(verifyFileMagicBytes(fakeHtml, "image/png")).toBe(false);
    expect(verifyFileMagicBytes(fakeHtml, "application/pdf")).toBe(false);
  });
});
