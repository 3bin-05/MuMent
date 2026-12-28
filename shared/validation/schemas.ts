import { z } from "zod";
import {
  APPROVED_LINKEDIN_HOSTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
  DEFAULT_ELIGIBLE_SEMESTERS,
} from "@shared/constants/programme";

const LINKEDIN_PLACEHOLDER_SLUGS = new Set([
  "your-name",
  "your-profile",
  "username",
  "user-name",
  "profile",
  "example",
  "test",
  "test-user",
  "johndoe",
  "john-doe",
]);

/**
 * Validates that a URL is an HTTPS/HTTP URL pointing to an exact approved LinkedIn host.
 * Prevents lookalike domains (e.g. linkedin.com.evil.com) and non-HTTP schemes (javascript:, data:).
 */
export function isValidLinkedInUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return (APPROVED_LINKEDIN_HOSTS as readonly string[]).includes(host);
  } catch {
    return false;
  }
}

/**
 * Validates a genuine personal LinkedIn profile URL (e.g. https://www.linkedin.com/in/username).
 */
export function isValidLinkedInProfileUrl(raw: string): boolean {
  if (!isValidLinkedInUrl(raw)) return false;
  try {
    const parsed = new URL(raw.trim());
    const match = /^\/in\/([a-zA-Z0-9%._-]{3,100})\/?$/.exec(parsed.pathname);
    if (!match?.[1]) return false;
    const slug = decodeURIComponent(match[1]).toLowerCase();
    if (LINKEDIN_PLACEHOLDER_SLUGS.has(slug)) return false;
    return /[a-z0-9]/i.test(slug);
  } catch {
    return false;
  }
}

/**
 * Validates a genuine LinkedIn post / activity URL (e.g. /posts/..., /feed/update/..., /pulse/...).
 */
export function isValidLinkedInPostUrl(raw: string): boolean {
  if (!isValidLinkedInUrl(raw)) return false;
  try {
    const parsed = new URL(raw.trim());
    return /^\/(posts|feed\/update|pulse)\/[a-zA-Z0-9%._:/-]{4,}$/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Normalizes a hashtag string for comparison while preserving canonical display casing elsewhere.
 */
export function normalizeHashtag(tag: string): string {
  const trimmed = tag.trim();
  if (!trimmed) return "";
  const withHash = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  return withHash.toLowerCase();
}

export function parseHashtagInput(input: string | string[]): string[] {
  const parts = Array.isArray(input)
    ? input
    : input
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of parts) {
    const cleaned = raw.startsWith("#") ? raw : `#${raw}`;
    const norm = cleaned.toLowerCase();
    if (norm.length > 1 && !seen.has(norm)) {
      seen.add(norm);
      result.push(cleaned);
    }
  }
  return result;
}

export function hasAllRequiredHashtags(declared: string[], required: string[]): boolean {
  const normalizedDeclared = new Set(declared.map(normalizeHashtag).filter(Boolean));
  return required.every((req) => normalizedDeclared.has(normalizeHashtag(req)));
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizeMuId(muId: string): string {
  return muId.trim().toLowerCase();
}

export const safeOptionalHttpUrlSchema = z
  .string()
  .trim()
  .max(500)
  .optional()
  .or(z.literal(""))
  .refine((val) => !val || isValidHttpUrl(val), {
    message: "Must be a valid http:// or https:// URL",
  });

export const linkedinProfileUrlSchema = z
  .string()
  .trim()
  .min(1, "LinkedIn profile URL is required")
  .max(500)
  .refine(isValidLinkedInProfileUrl, {
    message: "Provide a genuine LinkedIn profile URL (https://www.linkedin.com/in/your-handle)",
  });

export const linkedinPostUrlSchema = z
  .string()
  .trim()
  .min(1, "LinkedIn post URL is required")
  .max(500)
  .refine(isValidLinkedInPostUrl, {
    message:
      "Provide a genuine LinkedIn post URL (e.g. linkedin.com/posts/... or linkedin.com/feed/update/...)",
  });

export const muIdSchema = z
  .string()
  .trim()
  .min(10, "µ-ID must end with @mulearn (e.g. yourname@mulearn)")
  .max(80, "µ-ID must be 80 characters or fewer")
  .regex(
    /^[a-zA-Z0-9._-]{2,}@mulearn$/i,
    "µ-ID must end with @mulearn (for example, yourname@mulearn)"
  );

export const contactNumberSchema = z
  .string()
  .trim()
  .min(10, "Contact / WhatsApp number must contain at least 10 digits")
  .max(20, "Contact number must be 20 characters or fewer")
  .regex(/^\+?[0-9\s()-]{10,20}$/, "Enter a valid phone or WhatsApp number")
  .refine((val) => val.replace(/\D/g, "").length >= 10, {
    message: "Contact number must contain at least 10 digits",
  });

export const semesterSchema = z.enum(DEFAULT_ELIGIBLE_SEMESTERS, {
  errorMap: () => ({ message: "Select a valid class / semester (S1–S8)." }),
});

export const divisionSchema = z.enum(DEFAULT_ELIGIBLE_DIVISIONS, {
  errorMap: () => ({ message: "Select a valid division (A–D)." }),
});

/**
 * Strict onboarding registration payload.
 * `.strict()` guarantees unexpected privileged fields such as `role: "admin"` are rejected.
 */
export const onboardingRegistrationSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required").max(120),
    department: z.string().trim().min(2, "Department is required").max(120),
    semester: semesterSchema,
    division: divisionSchema,
    academicYear: z.string().trim().max(40).optional().default(""),
    muId: muIdSchema,
    linkedinUrl: linkedinProfileUrlSchema,
    contactNumber: contactNumberSchema,
    avatarEvidenceId: z.string().trim().max(80).optional().nullable(),
    useOAuthAvatar: z.boolean().optional().default(true),
    rulesAcknowledged: z.literal(true, {
      errorMap: () => ({ message: "You must acknowledge all µMENT programme rules to register" }),
    }),
    turnstileToken: z.string().trim().max(2048).optional(),
  })
  .strict();

/**
 * Strict allowlisted profile update schema. Never allows role, email, or eligibility mutation.
 */
export const profileUpdateSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    department: z.string().trim().min(2).max(120).optional(),
    semester: semesterSchema.optional(),
    division: z.string().trim().min(1).max(40).optional(),
    academicYear: z.string().trim().max(40).optional(),
    linkedinUrl: linkedinProfileUrlSchema.optional(),
    contactNumber: contactNumberSchema.optional(),
    avatarEvidenceId: z.string().trim().max(80).optional().nullable(),
  })
  .strict();

export const personalGoalSchema = z
  .object({
    title: z.string().trim().min(4, "Goal title must be at least 4 characters").max(140),
    category: z.string().trim().min(2, "Goal category is required").max(80),
    description: z.string().trim().min(20, "Describe your 30-day commitment (min 20 chars)").max(2000),
    expectedOutcome: z
      .string()
      .trim()
      .min(10, "Describe your expected outcome after 30 days")
      .max(1000),
  })
  .strict();

export const submissionTaskInputSchema = z
  .object({
    title: z.string().trim().min(2, "µLearn task title is required").max(250),
    taskHashtag: z
      .string()
      .trim()
      .min(2, "Official µLearn task hashtag is required")
      .max(120, "Task hashtag is too long"),
    taskUrl: safeOptionalHttpUrlSchema,
    description: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const dailySubmissionSchema = z
  .object({
    activityDescription: z
      .string()
      .trim()
      .min(15, "Describe your personal goal activity (min 15 characters)")
      .max(2000),
    learningSummary: z.string().trim().max(1000).optional().default(""),
    linkedinPostUrl: linkedinPostUrlSchema,
    declaredHashtags: z
      .array(z.string().trim().min(2).max(60))
      .min(1, "Declare the programme hashtags included in your LinkedIn post")
      .max(20),
    tasks: z
      .array(submissionTaskInputSchema)
      .min(1, "At least one completed µLearn dashboard task is required")
      .max(10),
    evidenceFileId: z.string().trim().max(80).optional().nullable(),
    additionalEvidenceUrl: safeOptionalHttpUrlSchema,
    turnstileToken: z.string().trim().max(2048).optional(),
  })
  .strict();

export const adminGoalDecisionSchema = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    remarks: z.string().trim().max(1000).optional().default(""),
    version: z.number().int().positive(),
  })
  .strict()
  .refine((d) => d.decision !== "rejected" || d.remarks.trim().length >= 5, {
    message: "Meaningful rejection remarks (min 5 characters) are required",
    path: ["remarks"],
  });

export const adminSubmissionDecisionSchema = z
  .object({
    decision: z.enum(["verified", "rejected"]),
    remarks: z.string().trim().max(1000).optional().default(""),
    rejectionReason: z.string().trim().max(300).optional().default(""),
    checklist: z.object({
      relatesToGoal: z.boolean(),
      linkedinMatchesActivity: z.boolean(),
      linkedinBelongsToParticipant: z.boolean(),
      requiredHashtagsPresent: z.boolean(),
      mulearnTaskReported: z.boolean(),
      mulearnTaskVerified: z.boolean(),
      evidenceRelevant: z.boolean(),
      appearsGenuine: z.boolean(),
    }),
    version: z.number().int().positive(),
  })
  .strict()
  .refine((d) => d.decision !== "rejected" || d.remarks.trim().length >= 5, {
    message: "Meaningful rejection remarks (min 5 characters) are required",
    path: ["remarks"],
  });

export const evidenceAuthorizeSchema = z
  .object({
    purpose: z.enum(["profile_avatar", "submission_evidence"]),
    mimeType: z.enum(["image/webp", "image/jpeg", "image/png", "application/pdf"]),
    fileSize: z.number().int().positive().max(2 * 1024 * 1024),
    originalFilename: z.string().trim().min(1).max(180),
    challengeDayId: z.string().trim().max(80).optional().nullable(),
  })
  .strict();

export const adminAnnouncementSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    body: z.string().trim().min(10).max(4000),
    priority: z.enum(["normal", "important", "urgent"]).default("normal"),
    publish: z.boolean().default(true),
  })
  .strict();

export const adminSettingsUpdateSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    activityStartDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD format")
      .nullable()
      .optional(),
    durationDays: z.number().int().min(1).max(90).optional(),
    registrationOpenAt: z.string().datetime().nullable().optional(),
    registrationCloseAt: z.string().datetime().nullable().optional(),
    status: z
      .enum([
        "draft",
        "registration_open",
        "registration_closed",
        "active",
        "verification",
        "completed",
        "archived",
      ])
      .optional(),
    requiredHashtags: z.array(z.string().trim().min(2).max(50)).min(1).max(10).optional(),
    config: z
      .object({
        allowDisqualifiedSubmissions: z.boolean().optional(),
        allowGoalRevisionAfterApproval: z.boolean().optional(),
        allowRejectedCorrectionWithinWindow: z.boolean().optional(),
        allowRejectedCorrectionAfterDeadline: z.boolean().optional(),
        maxEvidenceSizeBytes: z.number().int().min(50_000).max(5_000_000).optional(),
        maxPdfSizeBytes: z.number().int().min(100_000).max(10_000_000).optional(),
        eligibleDepartments: z.array(z.string().trim().min(2).max(120)).min(1).optional(),
        eligibleDivisions: z.array(z.string().trim().min(1).max(40)).min(1).optional(),
        goalCategories: z.array(z.string().trim().min(2).max(80)).min(1).optional(),
        officialContactEmail: z.string().email().nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const adminIncidentSchema = z
  .object({
    challengeDayId: z.string().trim().max(80).nullable().optional(),
    title: z.string().trim().min(4).max(160),
    description: z.string().trim().min(10).max(2000),
    incidentStartAt: z.string().datetime(),
    incidentEndAt: z.string().datetime(),
    extendedCloseAt: z.string().datetime().nullable().optional(),
  })
  .strict();
