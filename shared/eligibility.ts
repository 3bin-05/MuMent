import { isWindowClosed, isWindowOpen, toIstDateString } from "@shared/challenge-time";
import { DEFAULT_TIMEZONE } from "@shared/constants/programme";
import type {
  ChallengeDaySchedule,
  DayCalendarStatus,
  EligibilityStatus,
  GoalVerificationStatus,
  SubmissionVerificationStatus,
} from "@shared/types/domain";

export interface SubmissionStatusInput {
  challengeDayId: string;
  dayNumber: number;
  verificationStatus: SubmissionVerificationStatus;
  taskCount: number;
}

export interface DayEvaluation {
  dayNumber: number;
  activityDate: string;
  submissionOpenAt: string;
  effectiveCloseAt: string;
  status: DayCalendarStatus;
  hasSubmission: boolean;
  verificationStatus: SubmissionVerificationStatus | null;
}

export interface ConsistencySummary {
  totalDays: number;
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  missedDays: number;
  upcomingDays: number;
  totalMulearnTasks: number;
  currentStreak: number;
  longestStreak: number;
  firstMissedDay: number | null;
  submissionCompletionPercent: number;
  verifiedCompletionPercent: number;
  eligibilityStatus: EligibilityStatus;
  eligibilityReason: string;
  days: DayEvaluation[];
}

export interface EvaluateEligibilityParams {
  schedule: ChallengeDaySchedule[];
  submissions: SubmissionStatusInput[];
  goalStatus: GoalVerificationStatus | null;
  nowMs: number;
  timeZone?: string;
}

/**
 * Authoritative consistency and final completion eligibility calculator.
 * Used identically on server endpoints, dashboards, reports, and exports.
 */
export function evaluateParticipantConsistency({
  schedule,
  submissions,
  goalStatus,
  nowMs,
  timeZone = DEFAULT_TIMEZONE,
}: EvaluateEligibilityParams): ConsistencySummary {
  const ordered = [...schedule].sort((a, b) => a.dayNumber - b.dayNumber);
  const totalDays = ordered.length;
  const subByDayId = new Map<string, SubmissionStatusInput>();
  for (const sub of submissions) {
    subByDayId.set(sub.challengeDayId, sub);
  }

  const todayIst = toIstDateString(new Date(nowMs), timeZone);

  let submittedDays = 0;
  let verifiedDays = 0;
  let pendingReviewDays = 0;
  let rejectedDays = 0;
  let missedDays = 0;
  let upcomingDays = 0;
  let totalMulearnTasks = 0;
  let firstMissedDay: number | null = null;

  let runningStreak = 0;
  let longestStreak = 0;

  const days: DayEvaluation[] = [];

  for (const day of ordered) {
    const sub = subByDayId.get(day.id);

    if (sub) {
      submittedDays += 1;
      totalMulearnTasks += sub.taskCount;

      if (sub.verificationStatus === "verified") {
        verifiedDays += 1;
      } else if (sub.verificationStatus === "pending_review") {
        pendingReviewDays += 1;
      } else {
        rejectedDays += 1;
      }

      // Uninterrupted consistency streak counts days submitted without missing a window
      // before any missed day occurred. If a prior day was already missed, streak restarted.
      runningStreak += 1;
      if (runningStreak > longestStreak) {
        longestStreak = runningStreak;
      }

      days.push({
        dayNumber: day.dayNumber,
        activityDate: day.activityDate,
        submissionOpenAt: day.submissionOpenAt,
        effectiveCloseAt: day.effectiveCloseAt,
        status: sub.verificationStatus,
        hasSubmission: true,
        verificationStatus: sub.verificationStatus,
      });
      continue;
    }

    // No submission exists for this day yet.
    if (isWindowClosed(day, nowMs)) {
      missedDays += 1;
      if (firstMissedDay === null) {
        firstMissedDay = day.dayNumber;
      }
      runningStreak = 0;
      days.push({
        dayNumber: day.dayNumber,
        activityDate: day.activityDate,
        submissionOpenAt: day.submissionOpenAt,
        effectiveCloseAt: day.effectiveCloseAt,
        status: "missed",
        hasSubmission: false,
        verificationStatus: null,
      });
    } else if (isWindowOpen(day, nowMs)) {
      days.push({
        dayNumber: day.dayNumber,
        activityDate: day.activityDate,
        submissionOpenAt: day.submissionOpenAt,
        effectiveCloseAt: day.effectiveCloseAt,
        status: "window_open",
        hasSubmission: false,
        verificationStatus: null,
      });
    } else if (day.activityDate <= todayIst) {
      // Activity day has arrived/passed today, next-day submission window opens at 00:00 IST tomorrow.
      days.push({
        dayNumber: day.dayNumber,
        activityDate: day.activityDate,
        submissionOpenAt: day.submissionOpenAt,
        effectiveCloseAt: day.effectiveCloseAt,
        status: "window_not_open",
        hasSubmission: false,
        verificationStatus: null,
      });
    } else {
      upcomingDays += 1;
      days.push({
        dayNumber: day.dayNumber,
        activityDate: day.activityDate,
        submissionOpenAt: day.submissionOpenAt,
        effectiveCloseAt: day.effectiveCloseAt,
        status: "upcoming",
        hasSubmission: false,
        verificationStatus: null,
      });
    }
  }

  const currentStreak = runningStreak;
  const submissionCompletionPercent =
    totalDays > 0 ? Math.round((submittedDays / totalDays) * 1000) / 10 : 0;
  const verifiedCompletionPercent =
    totalDays > 0 ? Math.round((verifiedDays / totalDays) * 1000) / 10 : 0;

  let eligibilityStatus: EligibilityStatus;
  let eligibilityReason: string;

  if (goalStatus !== "approved") {
    eligibilityStatus = goalStatus === null ? "not_started" : "goal_awaiting_approval";
    eligibilityReason =
      goalStatus === "rejected"
        ? "Your personal goal requires revision and administrator approval before daily submissions unlock."
        : "Your personal goal is awaiting administrator verification.";
  } else if (missedDays > 0) {
    eligibilityStatus = "disqualified";
    eligibilityReason = `Missed required submission window on Day ${firstMissedDay}.`;
  } else if (totalDays === 0) {
    eligibilityStatus = "not_started";
    eligibilityReason = "Challenge schedule has not been configured yet.";
  } else if (submittedDays === totalDays) {
    if (rejectedDays > 0) {
      eligibilityStatus = "not_eligible_rejected";
      eligibilityReason = `${rejectedDays} submitted day(s) remain rejected and unresolved.`;
    } else if (pendingReviewDays > 0) {
      eligibilityStatus = "pending_final_verification";
      eligibilityReason = `All ${totalDays} daily submissions received; ${pendingReviewDays} awaiting administrator verification.`;
    } else {
      eligibilityStatus = "eligible";
      eligibilityReason = `All ${totalDays} required daily submissions verified with uninterrupted consistency.`;
    }
  } else {
    const firstDay = ordered[0];
    if (firstDay && todayIst < firstDay.activityDate) {
      eligibilityStatus = "not_started";
      eligibilityReason = "Personal goal approved. Programme activity has not started yet.";
    } else {
      eligibilityStatus = "maintaining_consistency";
      eligibilityReason = "Maintaining uninterrupted daily consistency.";
    }
  }

  return {
    totalDays,
    submittedDays,
    verifiedDays,
    pendingReviewDays,
    rejectedDays,
    missedDays,
    upcomingDays,
    totalMulearnTasks,
    currentStreak,
    longestStreak,
    firstMissedDay,
    submissionCompletionPercent,
    verifiedCompletionPercent,
    eligibilityStatus,
    eligibilityReason,
    days,
  };
}
