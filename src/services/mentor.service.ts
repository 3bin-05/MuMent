import { apiFetch } from "@/lib/api";
import type { MentorDoc, MentorSummaryStats, ReviewChecklist } from "@shared/types/domain";
import type { UnifiedAttachmentItem } from "@/components/shared/AttachmentPreview";

export interface MentorSummaryResponse {
  pendingSubmissionCount: number;
  pendingGoalCount: number;
  assignedStudentCount: number;
  totalApprovedReviews: number;
  totalRejectedReviews: number;
  isActive: boolean;
  availableForAssignment: boolean;
}

export interface MentorSubmissionQueueItem {
  id: string;
  type: "submission";
  studentUid: string;
  enrollmentId: string;
  studentName: string;
  studentMuId: string | null;
  studentDepartment: string | null;
  dayNumber: number;
  activityDate: string;
  activityDescription: string;
  linkedinPostUrl: string;
  declaredHashtags: string[];
  taskHashtag: string | null;
  muLearnTasks: Array<{
    id: string;
    title: string;
    taskHashtag: string | null;
    taskUrl: string | null;
  }>;
  attachmentCount: number;
  status: "pending_review" | "verified" | "rejected";
  reviewerRemarks: string | null;
  reviewedBy: string | null;
  reviewedByRole: string | null;
  version: number;
  timestamp: string;
  reviewedAt: string | null;
}

export interface MentorGoalQueueItem {
  id: string;
  type: "goal";
  studentUid: string;
  studentName: string;
  studentMuId: string | null;
  studentDepartment: string | null;
  title: string;
  category: string;
  description: string;
  expectedOutcome: string;
  status: "pending_review" | "approved" | "rejected";
  reviewerRemarks: string | null;
  reviewedBy: string | null;
  reviewedByRole: string | null;
  version: number;
  timestamp: string;
  reviewedAt: string | null;
}

export interface MentorSubmissionDetail extends MentorSubmissionQueueItem {
  approvedGoalTitle: string | null;
  learningSummary: string | null;
  additionalEvidenceUrl: string | null;
  attachments: UnifiedAttachmentItem[];
  reviewHistory: Array<{
    id: string;
    reviewerRole: string;
    previousStatus: string;
    newStatus: string;
    remarks: string | null;
    createdAt: string;
  }>;
}

export interface MentorCandidateUser {
  uid: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  role: string;
  accountStatus: string;
  muId: string | null;
}

export interface RedistributionPreview {
  mode: "preview" | "apply";
  scope: "unassigned" | "all" | "single" | "selected";
  totalStudents?: number;
  proposedChanges?: number;
  appliedChanges?: number;
  reassignedStudents?: number;
  movedPendingGoals?: number;
  movedPendingSubmissions?: number;
  mentorCounts?: Array<{
    uid: string;
    fullName: string | null;
    email: string;
    before: number;
    after: number;
  }>;
}

async function authHeaders(getIdToken: () => Promise<string | null>): Promise<HeadersInit> {
  const token = await getIdToken();
  if (!token) {
    throw new Error("You must be signed in to perform this action.");
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchMentorSummary(
  getIdToken: () => Promise<string | null>
): Promise<MentorSummaryResponse> {
  return apiFetch<MentorSummaryResponse>("/api/mentor/summary", {
    headers: await authHeaders(getIdToken),
  });
}

export async function fetchMentorQueue<T extends MentorSubmissionQueueItem | MentorGoalQueueItem>(
  getIdToken: () => Promise<string | null>,
  params: {
    type: "submissions" | "goals";
    status: string;
    sort: "oldest" | "newest";
    search?: string;
    day?: string;
    limit?: number;
    cursor?: string;
  }
): Promise<{
  type: "submissions" | "goals";
  status: string;
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
}> {
  const qs = new URLSearchParams({
    type: params.type,
    status: params.status,
    sort: params.sort,
    limit: String(params.limit ?? 20),
  });
  if (params.search?.trim()) qs.set("search", params.search.trim());
  if (params.day?.trim()) qs.set("day", params.day.trim());
  if (params.cursor?.trim()) qs.set("cursor", params.cursor.trim());

  return apiFetch(`/api/mentor/queue?${qs.toString()}`, {
    headers: await authHeaders(getIdToken),
  });
}

export async function fetchMentorDetail(
  getIdToken: () => Promise<string | null>,
  type: "submission" | "goal",
  id: string
): Promise<{ type: "submission" | "goal"; item: MentorSubmissionDetail | MentorGoalQueueItem }> {
  const qs = new URLSearchParams({ type, id });
  return apiFetch(`/api/mentor/detail?${qs.toString()}`, {
    headers: await authHeaders(getIdToken),
  });
}

export async function submitSubmissionReview(
  getIdToken: () => Promise<string | null>,
  payload: {
    submissionId: string;
    decision: "verified" | "rejected";
    remarks?: string;
    rejectionReason?: string;
    checklist?: ReviewChecklist;
    version: number;
    override?: boolean;
    overrideReason?: string;
  }
): Promise<{ ok: true; submission: Record<string, unknown> }> {
  const headers = await authHeaders(getIdToken);
  return apiFetch("/api/reviews/submission", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
}

export async function submitGoalReview(
  getIdToken: () => Promise<string | null>,
  payload: {
    goalId: string;
    decision: "approved" | "rejected";
    remarks?: string;
    version: number;
    override?: boolean;
    overrideReason?: string;
  }
): Promise<{ ok: true; goal: Record<string, unknown> }> {
  const headers = await authHeaders(getIdToken);
  return apiFetch("/api/reviews/goal", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
}

export async function fetchAdminMentors(
  getIdToken: () => Promise<string | null>
): Promise<{ mentors: MentorDoc[]; summary: MentorSummaryStats }> {
  return apiFetch("/api/admin/mentors", {
    headers: await authHeaders(getIdToken),
  });
}

export async function searchMentorCandidates(
  getIdToken: () => Promise<string | null>,
  queryText: string
): Promise<{ candidates: MentorCandidateUser[] }> {
  const qs = new URLSearchParams();
  if (queryText.trim()) qs.set("q", queryText.trim());
  return apiFetch(`/api/admin/mentors/candidates?${qs.toString()}`, {
    headers: await authHeaders(getIdToken),
  });
}

export async function fetchAdminMentorStudents(
  getIdToken: () => Promise<string | null>,
  mentorId: string
): Promise<{
  students: Array<{ uid: string; fullName: string | null; email: string; assignedMentorId: string }>;
}> {
  const qs = new URLSearchParams({ mentorId });
  return apiFetch(`/api/admin/mentors/students?${qs.toString()}`, {
    headers: await authHeaders(getIdToken),
  });
}

export async function promoteUserToMentor(
  getIdToken: () => Promise<string | null>,
  payload: { uid: string; isActive?: boolean; availableForAssignment?: boolean }
): Promise<{ ok: true; uid: string; role: "mentor" }> {
  return apiFetch("/api/admin/mentors/promote", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}

export async function updateMentorStatus(
  getIdToken: () => Promise<string | null>,
  payload: { uid: string; isActive?: boolean; availableForAssignment?: boolean }
): Promise<{ ok: true; uid: string }> {
  return apiFetch("/api/admin/mentors/update", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}

export async function demoteMentor(
  getIdToken: () => Promise<string | null>,
  payload: { uid: string; reassignToMentorId?: string | null }
): Promise<{ ok: true; uid: string; role: "user"; reassignedStudents: number }> {
  return apiFetch("/api/admin/mentors/demote", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}

export async function allocateMentors(
  getIdToken: () => Promise<string | null>,
  payload: {
    mode: "preview" | "apply";
    scope: "unassigned" | "all" | "single" | "selected";
    studentUids?: string[];
    targetMentorId?: string | null;
  }
): Promise<RedistributionPreview> {
  return apiFetch("/api/admin/mentors/allocate", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}

export async function autoAssignMentorAfterOnboarding(
  getIdToken: () => Promise<string | null>
): Promise<{
  assignedMentorId: string | null;
  alreadyAssigned: boolean;
  fallbackToAdmin: boolean;
}> {
  return apiFetch("/api/onboarding/assign-mentor", {
    method: "POST",
    headers: await authHeaders(getIdToken),
  });
}

export async function syncGoalMentorAssignment(
  getIdToken: () => Promise<string | null>,
  challengeId?: string
): Promise<{
  ok: true;
  enrollmentId: string;
  assignedMentorId: string | null;
  updatedPendingCount?: boolean;
  fallbackToAdmin?: boolean;
}> {
  return apiFetch("/api/goals/sync-mentor", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(challengeId ? { challengeId } : {}),
  });
}

export async function createSubmissionViaServer(
  getIdToken: () => Promise<string | null>,
  payload: Record<string, unknown>
): Promise<{ submission: Record<string, unknown>; catalogVersion: string }> {
  return apiFetch("/api/submissions/create", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}

export async function updateSubmissionViaServer(
  getIdToken: () => Promise<string | null>,
  payload: Record<string, unknown>
): Promise<{ submission: Record<string, unknown>; catalogVersion: string }> {
  return apiFetch("/api/submissions/update", {
    method: "POST",
    headers: await authHeaders(getIdToken),
    body: JSON.stringify(payload),
  });
}
