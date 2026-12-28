export type UserRole = "user" | "mentor" | "admin";

export type AccountStatus = "active" | "disabled";

export type ChallengeStatus =
  | "draft"
  | "registration_open"
  | "registration_closed"
  | "active"
  | "verification"
  | "completed"
  | "archived";

export type GoalVerificationStatus = "pending_review" | "approved" | "rejected";

export type SubmissionVerificationStatus = "pending_review" | "verified" | "rejected";

export type DayCalendarStatus =
  | "verified"
  | "pending_review"
  | "rejected"
  | "missed"
  | "window_open"
  | "window_not_open"
  | "upcoming";

export type EligibilityStatus =
  | "not_started"
  | "goal_awaiting_approval"
  | "maintaining_consistency"
  | "pending_final_verification"
  | "eligible"
  | "disqualified"
  | "not_eligible_rejected";

export interface AppUser {
  id: string;
  workosUserId: string;
  email: string;
  normalizedEmail: string;
  fullName: string | null;
  avatarUrl: string | null;
  role: UserRole;
  assignedMentorId?: string | null;
  onboardingCompleted: boolean;
  accountStatus: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StudentProfile {
  id: string;
  userId: string;
  department: string;
  semester?: string | null;
  division: string;
  academicYear: string | null;
  muId: string;
  normalizedMuId: string;
  linkedinUrl: string;
  contactNumber: string;
  profileCompleted: boolean;
  rulesAcknowledged: boolean;
  acknowledgedAt: string | null;
  policyVersion: string;
  assignedMentorId?: string | null;
}

export interface MentorDoc {
  uid: string;
  email: string;
  fullName: string | null;
  avatarUrl: string | null;
  isActive: boolean;
  availableForAssignment: boolean;
  assignedStudentCount: number;
  pendingGoalCount: number;
  pendingSubmissionCount: number;
  totalApprovedReviews: number;
  totalRejectedReviews: number;
  lastAssignedAt: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
}

export interface MentorSummaryStats {
  totalMentors: number;
  activeMentors: number;
  inactiveMentors: number;
  assignedStudents: number;
  unassignedStudents: number;
  pendingGoalReviews: number;
  pendingSubmissionReviews: number;
  totalApprovedReviews: number;
  totalRejectedReviews: number;
}

export interface ChallengeConfig {
  allowDisqualifiedSubmissions: boolean;
  allowGoalRevisionAfterApproval: boolean;
  allowRejectedCorrectionWithinWindow: boolean;
  allowRejectedCorrectionAfterDeadline: boolean;
  maxEvidenceSizeBytes: number;
  maxPdfSizeBytes: number;
  maxEvidenceFilesPerSubmission: number;
  eligibleDepartments: string[];
  eligibleDivisions: string[];
  goalCategories: string[];
  officialContactEmail: string | null;
  communityLinks: Array<{ label: string; url: string }>;
}

export interface ChallengeSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  activityStartDate: string | null;
  activityEndDate: string | null;
  durationDays: number;
  timezone: string;
  registrationOpenAt: string | null;
  registrationCloseAt: string | null;
  status: ChallengeStatus;
  requiredHashtags: string[];
  config: ChallengeConfig;
  rulesLockedAt: string | null;
}

export interface ChallengeDaySchedule {
  id: string;
  challengeId: string;
  dayNumber: number;
  activityDate: string;
  submissionOpenAt: string;
  submissionCloseAt: string;
  effectiveCloseAt: string;
}

export interface ReviewChecklist {
  relatesToGoal: boolean;
  linkedinMatchesActivity: boolean;
  linkedinBelongsToParticipant: boolean;
  requiredHashtagsPresent: boolean;
  mulearnTaskReported: boolean;
  mulearnTaskVerified: boolean;
  evidenceRelevant: boolean;
  appearsGenuine: boolean;
}

export type StorageProvider = "backblaze-b2" | "cloudinary";

export interface AttachmentSummary {
  fileId: string;
  provider: StorageProvider;
  objectKey?: string | null;
  fileName: string;
  contentType: string;
  size: number;
  status: "pending" | "validated" | "attached" | "rejected" | "deleted";
  uploadedAt: string;
}
