import type { ChallengeConfig } from "../types/domain";

export const PLATFORM_NAME = "µMENT";
export const ORGANISATION_NAME = "µLearn SBC";
export const PARENT_ORGANISATION_NAME = "µLearn Foundation";
export const INSTITUTION_NAME = "Sree Buddha College of Engineering";
export const PROGRAMME_NAME = "AUDERE ’26";
export const DEFAULT_TIMEZONE = "Asia/Kolkata";
export const DEFAULT_DURATION_DAYS = 30;
export const DEFAULT_PROGRAMME_START_DATE = "2027-01-04";
export const DEFAULT_PROGRAMME_END_DATE = "2027-02-02";
export const POLICY_VERSION = "2026.1";

export const DEFAULT_GOAL_CATEGORIES = [
  "Programming",
  "Web development",
  "Artificial intelligence",
  "Reading",
  "Fitness",
  "Music",
  "Design",
  "Personal project",
  "Skill development",
  "Other",
] as const;

export const DEFAULT_ELIGIBLE_DEPARTMENTS = [
  "Computer Science & Engineering (CSE)",
  "Artificial Intelligence & Machine Learning (AI & ML)",
  "Computer Science & Engineering (AI)",
  "Electronics & Communication Engineering (ECE)",
  "Electrical & Electronics Engineering (EEE)",
  "Mechanical Engineering (ME)",
  "Civil Engineering (CE)",
  "Biotechnology & Biochemical Engineering (BT)",
] as const;

export const DEFAULT_ELIGIBLE_SEMESTERS = [
  "S1",
  "S2",
  "S3",
  "S4",
  "S5",
  "S6",
  "S7",
  "S8",
] as const;

export const DEFAULT_ELIGIBLE_DIVISIONS = ["A", "B", "C", "D"] as const;

export const SEMESTER_ACADEMIC_YEAR_MAP: Record<
  (typeof DEFAULT_ELIGIBLE_SEMESTERS)[number],
  string
> = {
  S1: "First Year",
  S2: "First Year",
  S3: "Second Year",
  S4: "Second Year",
  S5: "Third Year",
  S6: "Third Year",
  S7: "Fourth Year",
  S8: "Fourth Year",
};

export function getAcademicYearForSemester(semester: string): string {
  const normalized = semester.trim().toUpperCase();
  if (normalized in SEMESTER_ACADEMIC_YEAR_MAP) {
    return SEMESTER_ACADEMIC_YEAR_MAP[
      normalized as (typeof DEFAULT_ELIGIBLE_SEMESTERS)[number]
    ];
  }
  return "";
}

export const DEFAULT_REQUIRED_HASHTAGS = ["#uMENT", "#uLearnSBC", "#AUDERE26"] as const;

export const APPROVED_LINKEDIN_HOSTS = ["linkedin.com", "www.linkedin.com", "in.linkedin.com"] as const;

export const FILE_UPLOAD_LIMITS = {
  PROFILE_AVATAR_MAX_BYTES: 500 * 1024, // 500 KB (Cloudinary)
  EVIDENCE_IMAGE_TARGET_BYTES: 240 * 1024, // 240 KB (150-250 KB screenshot target)
  EVIDENCE_IMAGE_MAX_BYTES: 1024 * 1024, // 1 MB (legacy Cloudinary)
  EVIDENCE_PDF_MAX_BYTES: 2 * 1024 * 1024, // 2 MB (legacy Cloudinary)
  MAX_FILES_PER_SUBMISSION: 1,
} as const;

export const B2_UPLOAD_LIMITS = {
  IMAGE_TARGET_BYTES: 220 * 1024, // 220 KB compression target so images fit comfortably under 300 KB
  IMAGE_MAX_BYTES: 300 * 1024, // 300 KB (Backblaze B2 per-file cap)
  PDF_MAX_BYTES: 300 * 1024, // 300 KB (Backblaze B2 per-file cap)
  MAX_FILES_PER_SUBMISSION: 1,
} as const;

export const ALLOWED_IMAGE_MIME_TYPES = ["image/webp", "image/jpeg", "image/png"] as const;
export const ALLOWED_EVIDENCE_MIME_TYPES = [
  "image/webp",
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const REJECTION_REASON_TEMPLATES = [
  "LinkedIn post link is inaccessible, private, or does not match the reported activity.",
  "Required official programme hashtags are missing or incomplete on the LinkedIn update.",
  "Reported µLearn dashboard task could not be matched or lacks sufficient detail.",
  "Personal goal activity description does not align with the approved 30-day goal.",
  "Submitted activity or evidence duplicates a previous day's submission.",
] as const;

export const DEFAULT_CHALLENGE_CONFIG: ChallengeConfig = {
  allowDisqualifiedSubmissions: true,
  allowGoalRevisionAfterApproval: false,
  allowRejectedCorrectionWithinWindow: true,
  allowRejectedCorrectionAfterDeadline: false,
  maxEvidenceSizeBytes: FILE_UPLOAD_LIMITS.EVIDENCE_IMAGE_MAX_BYTES,
  maxPdfSizeBytes: FILE_UPLOAD_LIMITS.EVIDENCE_PDF_MAX_BYTES,
  maxEvidenceFilesPerSubmission: FILE_UPLOAD_LIMITS.MAX_FILES_PER_SUBMISSION,
  eligibleDepartments: [...DEFAULT_ELIGIBLE_DEPARTMENTS],
  eligibleDivisions: [...DEFAULT_ELIGIBLE_DIVISIONS],
  goalCategories: [...DEFAULT_GOAL_CATEGORIES],
  officialContactEmail: null,
  communityLinks: [],
};
