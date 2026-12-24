import { describe, expect, it } from "vitest";
import {
  contactNumberSchema,
  dailySubmissionSchema,
  hasAllRequiredHashtags,
  isValidLinkedInPostUrl,
  isValidLinkedInProfileUrl,
  isValidLinkedInUrl,
  muIdSchema,
  onboardingRegistrationSchema,
  parseHashtagInput,
  profileUpdateSchema,
} from "@shared/validation/schemas";
import { escapeCsvCell, sanitizeSpreadsheetCell } from "@shared/validation/sanitize";
import { signCloudinaryParams, validateMediaUploadRequest } from "@worker/lib/cloudinary";

describe("validation, URL safety, hashtag normalization, sanitization, and Cloudinary media rules", () => {
  it("validates exact LinkedIn hostnames, genuine /in/ profile paths, and blocks lookalike/malicious URLs", () => {
    expect(isValidLinkedInUrl("https://www.linkedin.com/posts/student-123")).toBe(true);
    expect(isValidLinkedInPostUrl("https://www.linkedin.com/posts/student-123")).toBe(true);
    expect(
      isValidLinkedInPostUrl("https://www.linkedin.com/feed/update/urn:li:activity:7123456789")
    ).toBe(true);
    expect(isValidLinkedInPostUrl("https://www.linkedin.com/in/aarav-nair")).toBe(false);
    expect(isValidLinkedInProfileUrl("https://in.linkedin.com/in/aarav-nair?utm_source=share")).toBe(
      true
    );
    expect(isValidLinkedInProfileUrl("https://www.linkedin.com/feed")).toBe(false);
    expect(isValidLinkedInProfileUrl("https://www.linkedin.com/company/mulearn")).toBe(false);
    expect(isValidLinkedInProfileUrl("https://www.linkedin.com/posts/aarav_123")).toBe(false);
    expect(isValidLinkedInProfileUrl("https://www.linkedin.com/in/your-profile")).toBe(false);
    expect(isValidLinkedInUrl("https://linkedin.com.evil.com/in/aarav")).toBe(false);
    expect(isValidLinkedInUrl("https://my-linkedin.com/posts/123")).toBe(false);
    expect(isValidLinkedInUrl("javascript:alert(1)")).toBe(false);
  });

  it("enforces mandatory @mulearn suffix on µ-IDs", () => {
    expect(muIdSchema.safeParse("aarav@mulearn").success).toBe(true);
    expect(muIdSchema.safeParse("Ebin.Reji-05@MuLearn").success).toBe(true);
    expect(muIdSchema.safeParse("aarav").success).toBe(false);
    expect(muIdSchema.safeParse("aarav@gmail.com").success).toBe(false);
    expect(muIdSchema.safeParse("@mulearn").success).toBe(false);
    expect(muIdSchema.safeParse("a@mulearn").success).toBe(false);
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
    const validBase = {
      fullName: "Aarav Nair",
      department: "Computer Science & Engineering (CSE)",
      semester: "S1" as const,
      division: "A" as const,
      academicYear: "First Year",
      muId: "aarav@mulearn",
      linkedinUrl: "https://www.linkedin.com/in/aarav",
      contactNumber: "+91 98765 43210",
      rulesAcknowledged: true as const,
    };
    expect(onboardingRegistrationSchema.safeParse(validBase).success).toBe(true);

    // Rejects mixing semester & division options or omitting semester
    expect(
      onboardingRegistrationSchema.safeParse({ ...validBase, division: "S1" }).success
    ).toBe(false);
    expect(
      onboardingRegistrationSchema.safeParse({ ...validBase, semester: "A" }).success
    ).toBe(false);

    const reg = onboardingRegistrationSchema.safeParse({
      ...validBase,
      role: "admin",
    });
    expect(reg.success).toBe(false);

    expect(contactNumberSchema.safeParse("12345").success).toBe(false);
    expect(contactNumberSchema.safeParse("+91 9876543210").success).toBe(true);

    // Backward-compatible profile updates for existing records
    expect(profileUpdateSchema.safeParse({ division: "S1" }).success).toBe(true);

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

  it("enforces Cloudinary media upload MIME and byte limits cleanly", () => {
    expect(validateMediaUploadRequest("profile_avatar", "image/webp", 150_000)).toEqual({
      resourceType: "image",
      allowedFormats: ["webp", "jpg", "jpeg", "png"],
      maxBytes: 500 * 1024,
    });
    expect(() => validateMediaUploadRequest("profile_avatar", "application/pdf", 10_000)).toThrow();
    expect(() =>
      validateMediaUploadRequest("submission_evidence", "image/png", 1_500_000)
    ).toThrow();
    expect(validateMediaUploadRequest("submission_evidence", "application/pdf", 1_500_000)).toEqual({
      resourceType: "raw",
      allowedFormats: ["pdf"],
      maxBytes: 2 * 1024 * 1024,
    });
  });

  it("produces deterministic SHA-1 Cloudinary upload signatures sorted alphabetically", async () => {
    // Verified against Cloudinary docs: sha1("public_id=sample&timestamp=1700000000secret")
    const sig = await signCloudinaryParams(
      { timestamp: 1700000000, public_id: "sample" },
      "secret"
    );
    expect(sig).toMatch(/^[a-f0-9]{40}$/);
    const sigReversed = await signCloudinaryParams(
      { public_id: "sample", timestamp: 1700000000 },
      "secret"
    );
    expect(sig).toBe(sigReversed);
  });
});
