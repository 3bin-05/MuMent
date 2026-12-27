import {
  doc,
  getDoc,
  onSnapshot,
  Timestamp,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import type {
  GoalVerificationStatus,
  SubmissionVerificationStatus,
} from "@shared/types/domain";

export const PROGRESS_SCHEMA_VERSION = 1;

export interface StudentProgressSummaryDoc {
  uid: string;
  challengeId: string;
  enrollmentId: string;
  goalStatus: GoalVerificationStatus | null;
  goalTitle: string | null;
  goalCategory: string | null;
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  totalMulearnTasks: number;
  /** Compact dayId -> verification status map (at most 30 entries). */
  dayStatuses: Record<string, SubmissionVerificationStatus>;
  /** Compact dayId -> µLearn task count map (at most 30 entries). */
  dayTaskCounts: Record<string, number>;
  lastSubmittedAt: string | null;
  lastReviewedAt: string | null;
  schemaVersion: number;
  updatedAt: string;
}

export interface StudentDisplaySnapshot {
  studentName?: string | null;
  studentEmail?: string | null;
  studentMuId?: string | null;
  studentDepartment?: string | null;
  studentDivision?: string | null;
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return null;
}

export function mapProgressSummaryDoc(
  id: string,
  d: Record<string, unknown>
): StudentProgressSummaryDoc {
  const rawStatuses =
    d["dayStatuses"] && typeof d["dayStatuses"] === "object"
      ? (d["dayStatuses"] as Record<string, unknown>)
      : {};
  const dayStatuses: Record<string, SubmissionVerificationStatus> = {};
  for (const [k, v] of Object.entries(rawStatuses)) {
    if (v === "verified" || v === "pending_review" || v === "rejected") {
      dayStatuses[k] = v;
    }
  }

  const rawCounts =
    d["dayTaskCounts"] && typeof d["dayTaskCounts"] === "object"
      ? (d["dayTaskCounts"] as Record<string, unknown>)
      : {};
  const dayTaskCounts: Record<string, number> = {};
  for (const [k, v] of Object.entries(rawCounts)) {
    const n = Number(v);
    if (Number.isFinite(n) && n >= 0) {
      dayTaskCounts[k] = n;
    }
  }

  const goalStatus = d["goalStatus"];
  const normalizedGoalStatus: GoalVerificationStatus | null =
    goalStatus === "pending_review" || goalStatus === "approved" || goalStatus === "rejected"
      ? goalStatus
      : null;

  return {
    uid: String(d["uid"] ?? ""),
    challengeId: String(d["challengeId"] ?? PRIMARY_CHALLENGE_ID),
    enrollmentId: String(d["enrollmentId"] ?? id),
    goalStatus: normalizedGoalStatus,
    goalTitle: typeof d["goalTitle"] === "string" ? d["goalTitle"] : null,
    goalCategory: typeof d["goalCategory"] === "string" ? d["goalCategory"] : null,
    submittedDays: Math.max(0, Number(d["submittedDays"] ?? 0)),
    verifiedDays: Math.max(0, Number(d["verifiedDays"] ?? 0)),
    pendingReviewDays: Math.max(0, Number(d["pendingReviewDays"] ?? 0)),
    rejectedDays: Math.max(0, Number(d["rejectedDays"] ?? 0)),
    totalMulearnTasks: Math.max(0, Number(d["totalMulearnTasks"] ?? 0)),
    dayStatuses,
    dayTaskCounts,
    lastSubmittedAt: toIsoOrNull(d["lastSubmittedAt"]),
    lastReviewedAt: toIsoOrNull(d["lastReviewedAt"]),
    schemaVersion: Number(d["schemaVersion"] ?? PROGRESS_SCHEMA_VERSION),
    updatedAt: toIsoOrNull(d["updatedAt"]) ?? new Date().toISOString(),
  };
}

/**
 * Pure helper that recomputes aggregate counters from day maps so repeated/retried
 * updates are strictly idempotent and counters can never drift or go negative.
 */
export function computeProgressCounters(
  dayStatuses: Record<string, SubmissionVerificationStatus>,
  dayTaskCounts: Record<string, number>
): {
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  totalMulearnTasks: number;
} {
  let submittedDays = 0;
  let verifiedDays = 0;
  let pendingReviewDays = 0;
  let rejectedDays = 0;
  let totalMulearnTasks = 0;

  for (const [dayId, status] of Object.entries(dayStatuses)) {
    submittedDays += 1;
    if (status === "verified") verifiedDays += 1;
    else if (status === "pending_review") pendingReviewDays += 1;
    else if (status === "rejected") rejectedDays += 1;
    totalMulearnTasks += Math.max(0, dayTaskCounts[dayId] ?? 0);
  }

  return {
    submittedDays,
    verifiedDays,
    pendingReviewDays,
    rejectedDays,
    totalMulearnTasks,
  };
}

export async function fetchStudentProgress(
  db: Firestore,
  enrollmentId: string
): Promise<StudentProgressSummaryDoc | null> {
  const snap = await getDoc(doc(db, "progress", enrollmentId));
  if (!snap.exists()) return null;
  return mapProgressSummaryDoc(snap.id, snap.data() as Record<string, unknown>);
}

export function subscribeStudentProgress(
  db: Firestore,
  enrollmentId: string,
  onProgress: (progress: StudentProgressSummaryDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  return onSnapshot(
    doc(db, "progress", enrollmentId),
    (snap) => {
      if (!snap.exists()) {
        onProgress(null);
        return;
      }
      onProgress(mapProgressSummaryDoc(snap.id, snap.data() as Record<string, unknown>));
    },
    (err) => onError?.(err)
  );
}
