import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from "firebase/firestore";
import { findActiveSubmissionDay, getCurrentProgrammeDayNumber } from "@shared/challenge-time";
import { evaluateParticipantConsistency, type ConsistencySummary } from "@shared/eligibility";
import { fetchChallengeAndSchedule, PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import { fetchPersonalGoal, type PersonalGoalDoc } from "@/services/goal.service";
import { fetchStudentSubmissions, type DailySubmissionDoc } from "@/services/submission.service";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export interface StudentNotificationItem {
  id: string;
  type: string;
  title: string;
  message: string;
  resourceType: string | null;
  resourceId: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface AnnouncementDoc {
  id: string;
  title: string;
  body: string;
  priority: "normal" | "important" | "urgent";
  isPublished: boolean;
  publishedAt: string | null;
  createdAt: string;
}

export interface StudentDashboardData {
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
  enrollmentId: string;
  goal: PersonalGoalDoc | null;
  consistency: ConsistencySummary;
  currentProgrammeDay: number;
  activeWindow: ChallengeDaySchedule | null;
  activeDaySubmission: DailySubmissionDoc | null;
  nextWindow: ChallengeDaySchedule | null;
  submissions: DailySubmissionDoc[];
  notifications: StudentNotificationItem[];
  announcements: AnnouncementDoc[];
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export async function fetchStudentNotificationsList(
  db: Firestore,
  uid: string
): Promise<StudentNotificationItem[]> {
  const notifSnap = await getDocs(
    query(collection(db, "notifications", uid, "items"), orderBy("createdAt", "desc"), limit(50))
  );

  return notifSnap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      type: String(raw["type"] ?? "info"),
      title: String(raw["title"] ?? ""),
      message: String(raw["message"] ?? ""),
      resourceType: typeof raw["resourceType"] === "string" ? raw["resourceType"] : null,
      resourceId: typeof raw["resourceId"] === "string" ? raw["resourceId"] : null,
      isRead: raw["isRead"] === true,
      createdAt: toIso(raw["createdAt"]),
    };
  });
}

export async function fetchPublishedAnnouncements(
  db: Firestore,
  challengeId = PRIMARY_CHALLENGE_ID
): Promise<AnnouncementDoc[]> {
  const annSnap = await getDocs(
    query(
      collection(db, "announcements"),
      where("challengeId", "==", challengeId),
      where("isPublished", "==", true),
      limit(20)
    )
  );

  return annSnap.docs
    .map((d) => {
      const raw = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        title: String(raw["title"] ?? ""),
        body: String(raw["body"] ?? ""),
        priority: (raw["priority"] as AnnouncementDoc["priority"]) ?? "normal",
        isPublished: raw["isPublished"] === true,
        publishedAt: raw["publishedAt"] ? toIso(raw["publishedAt"]) : null,
        createdAt: toIso(raw["createdAt"]),
      };
    })
    .sort((a, b) => Date.parse(b.publishedAt ?? b.createdAt) - Date.parse(a.publishedAt ?? a.createdAt))
    .slice(0, 10);
}

export async function fetchStudentNotifications(
  db: Firestore,
  uid: string
): Promise<{ notifications: StudentNotificationItem[]; announcements: AnnouncementDoc[] }> {
  const [notifications, announcements] = await Promise.all([
    fetchStudentNotificationsList(db, uid),
    fetchPublishedAnnouncements(db, PRIMARY_CHALLENGE_ID),
  ]);
  return { notifications, announcements };
}

export async function markStudentNotificationRead(
  db: Firestore,
  uid: string,
  notificationId: string
): Promise<void> {
  await updateDoc(doc(db, "notifications", uid, "items", notificationId), {
    isRead: true,
    readAt: serverTimestamp(),
  });
}

export function buildStudentDashboardData(params: {
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
  enrollmentId: string;
  goal: PersonalGoalDoc | null;
  submissions: DailySubmissionDoc[];
  notifications: StudentNotificationItem[];
  announcements: AnnouncementDoc[];
  nowMs?: number;
}): StudentDashboardData {
  const nowMs = params.nowMs ?? Date.now();
  const { challenge, schedule, enrollmentId, goal, submissions, notifications, announcements } =
    params;

  const consistency = evaluateParticipantConsistency({
    schedule,
    submissions: submissions.map((s) => ({
      challengeDayId: s.dayId,
      dayNumber: s.dayNumber,
      verificationStatus: s.status,
      taskCount: s.muLearnTasks.length,
    })),
    goalStatus: goal?.verificationStatus ?? null,
    nowMs,
    timeZone: challenge.timezone,
  });

  const activeWindow = findActiveSubmissionDay(schedule, nowMs);
  const activeDaySubmission = activeWindow
    ? submissions.find((s) => s.dayId === activeWindow.id) ?? null
    : null;
  const nextWindow = schedule.find((d) => Date.parse(d.submissionOpenAt) > nowMs) ?? null;

  const currentProgrammeDay = getCurrentProgrammeDayNumber(
    challenge.activityStartDate,
    challenge.durationDays,
    nowMs,
    challenge.timezone
  );

  return {
    challenge,
    schedule,
    enrollmentId,
    goal,
    consistency,
    currentProgrammeDay,
    activeWindow,
    activeDaySubmission,
    nextWindow,
    submissions,
    notifications,
    announcements,
  };
}

const sessionWrittenAlertIds = new Set<string>();

/**
 * Writes deterministic reminder/broken-streak alerts at most once per session
 * and only when not already present in the student's notification feed.
 */
export async function ensureStudentDashboardAlerts(params: {
  db: Firestore;
  uid: string;
  data: StudentDashboardData;
}): Promise<boolean> {
  const { db, uid, data } = params;
  const { consistency, enrollmentId, goal, activeWindow, activeDaySubmission, notifications } =
    data;

  if (consistency.missedDays > 0 && consistency.firstMissedDay) {
    const dedupId = `consistency_broken_${enrollmentId}_day${consistency.firstMissedDay}`;
    if (
      sessionWrittenAlertIds.has(dedupId) ||
      notifications.some((n) => n.id === dedupId)
    ) {
      return false;
    }
    sessionWrittenAlertIds.add(dedupId);
    await setDoc(doc(db, "notifications", uid, "items", dedupId), {
      type: "consistency_broken",
      title: "Consistency streak ended",
      message: `Your consistency streak ended on Day ${consistency.firstMissedDay}. Previous submissions remain preserved in your profile.`,
      resourceType: "enrollment",
      resourceId: enrollmentId,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    });
    return true;
  }

  if (goal?.verificationStatus === "approved" && activeWindow && !activeDaySubmission) {
    const dedupId = `reminder_${enrollmentId}_${activeWindow.id}`;
    if (
      sessionWrittenAlertIds.has(dedupId) ||
      notifications.some((n) => n.id === dedupId)
    ) {
      return false;
    }
    sessionWrittenAlertIds.add(dedupId);
    await setDoc(doc(db, "notifications", uid, "items", dedupId), {
      type: "pending_submission_reminder",
      title: `Day ${activeWindow.dayNumber} submission window open`,
      message: `Submit your Day ${activeWindow.dayNumber} personal goal progress, µLearn task, and LinkedIn post before midnight IST.`,
      resourceType: "challenge_day",
      resourceId: activeWindow.id,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    });
    return true;
  }

  return false;
}

export async function loadStudentDashboardData(
  db: Firestore,
  uid: string
): Promise<StudentDashboardData> {
  const enrollmentId = `${PRIMARY_CHALLENGE_ID}_${uid}`;
  const [{ challenge, schedule }, goal, submissions, alertBundle] = await Promise.all([
    fetchChallengeAndSchedule(db),
    fetchPersonalGoal(db, enrollmentId),
    fetchStudentSubmissions(db, enrollmentId, uid),
    fetchStudentNotifications(db, uid),
  ]);

  const data = buildStudentDashboardData({
    challenge,
    schedule,
    enrollmentId,
    goal,
    submissions,
    notifications: alertBundle.notifications,
    announcements: alertBundle.announcements,
  });

  await ensureStudentDashboardAlerts({ db, uid, data });
  return data;
}
