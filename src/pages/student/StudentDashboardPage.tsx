import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Calendar, CheckCircle2, Clock } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { DeadlineCountdown } from "@/components/shared/DeadlineCountdown";
import { StatePanel } from "@/components/shared/StatePanel";
import { VerificationStatusBadge } from "@/components/shared/StatusBadge";
import type { CalendarSubmissionInfo } from "@/components/student/ConsistencyCalendar";
import { StudentMonthlyCalendar } from "@/components/student/StudentMonthlyCalendar";
import { BrokenStreakBanner } from "@/components/student/BrokenStreakBanner";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { formatIstDateTime } from "@shared/challenge-time";

export function StudentDashboardPage() {
  const { user } = useAppAuth();
  const { data, isLoading, isError, error, refetch } = useStudentDashboard();

  const submissionsByDay = useMemo(() => {
    const map = new Map<number, CalendarSubmissionInfo>();
    if (!data) return map;
    for (const s of data.submissions) {
      map.set(s.dayNumber, {
        id: s.id,
        dayNumber: s.dayNumber,
        activityDescription: s.activityDescription,
        linkedinPostUrl: s.linkedinPostUrl,
        declaredHashtags: s.declaredHashtags,
        verificationStatus: s.status,
        reviewerRemarks: s.reviewerRemarks,
        submittedAt: s.submittedAt,
        tasks: s.muLearnTasks.map((t) => ({ id: t.id, title: t.title, taskUrl: t.taskUrl })),
      });
    }
    return map;
  }, [data]);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-16 w-full rounded-[14px]" />
        <Skeleton className="h-20 w-full rounded-[14px]" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Skeleton className="h-28 rounded-[14px]" />
          <Skeleton className="h-28 rounded-[14px]" />
          <Skeleton className="h-28 rounded-[14px]" />
          <Skeleton className="h-28 rounded-[14px]" />
        </div>
        <Skeleton className="h-80 w-full rounded-[14px]" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load your student dashboard"
        description={error instanceof Error ? error.message : "Firestore or network error."}
        onRetry={() => void refetch()}
      />
    );
  }

  const {
    challenge,
    goal,
    consistency,
    currentProgrammeDay,
    activeWindow,
    activeDaySubmission,
    nextWindow,
    announcements,
  } = data;

  const missedDayObj = consistency.firstMissedDay
    ? consistency.days.find((d) => d.dayNumber === consistency.firstMissedDay)
    : undefined;

  const firstName = user?.fullName?.trim().split(/\s+/)[0] || "Participant";
  const phaseLabel =
    currentProgrammeDay > 0 && currentProgrammeDay <= challenge.durationDays
      ? `Day ${currentProgrammeDay} / ${challenge.durationDays}`
      : currentProgrammeDay > challenge.durationDays
        ? "Activity phase concluded"
        : "Pre-challenge";

  const statusPillLabel =
    consistency.eligibilityStatus === "eligible"
      ? "Completed · Eligible"
      : consistency.eligibilityStatus === "disqualified"
        ? "Disqualified"
        : consistency.eligibilityStatus === "not_eligible_rejected"
          ? "Not eligible"
          : consistency.eligibilityStatus === "pending_final_verification"
            ? "Pending verification"
            : consistency.eligibilityStatus === "maintaining_consistency"
              ? currentProgrammeDay > 0
                ? `Day ${currentProgrammeDay} active`
                : "Consistent"
              : currentProgrammeDay <= 0
                ? "Not started"
                : `Day ${currentProgrammeDay} active`;

  return (
    <div className="space-y-5">
      {/* Greeting Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
            Welcome back, {firstName}.
          </h1>
          <p className="mt-1 text-[13px] leading-[18px] text-[#625B70]">
            {challenge.name} · {phaseLabel}
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium ${
            consistency.eligibilityStatus === "disqualified"
              ? "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]"
              : consistency.eligibilityStatus === "eligible"
                ? "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]"
                : "border-[#E7E0F0] bg-white text-[#4A4358]"
          }`}
        >
          <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusPillLabel}</span>
        </span>
      </div>

      {consistency.eligibilityStatus === "disqualified" && (
        <BrokenStreakBanner
          missedDay={missedDayObj}
          longestStreak={consistency.longestStreak}
          allowContinuedSubmissions={challenge.config.allowDisqualifiedSubmissions}
        />
      )}

      {/* Primary Action Banner */}
      {!goal ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-[#DDD6FE] bg-[#F2ECFD] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2 className="font-heading text-[16px] leading-[22px] font-semibold text-[#110D1B]">
              Set your 30-day personal goal
            </h2>
            <p className="mt-0.5 text-[13px] leading-[18px] text-[#4A4358]">
              Submit your goal for µLearn SBC review before daily submissions begin.
            </p>
          </div>
          <Link
            to="/student/goal"
            className="inline-flex w-full shrink-0 items-center justify-center rounded-[10px] bg-[#6D28D9] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] sm:w-auto"
          >
            Create personal goal
          </Link>
        </div>
      ) : goal.verificationStatus !== "approved" ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-[#DDD6FE] bg-[#F2ECFD] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2 className="font-heading text-[16px] leading-[22px] font-semibold text-[#110D1B]">
              {goal.verificationStatus === "rejected"
                ? "Personal goal needs revision"
                : "Daily submissions unlock after goal approval"}
            </h2>
            <p className="mt-0.5 text-[13px] leading-[18px] text-[#4A4358]">
              {goal.verificationStatus === "rejected"
                ? `Your goal was rejected: "${goal.reviewerRemarks ?? "Please revise."}" Update and resubmit it.`
                : "Your personal goal is awaiting administrator verification by µLearn SBC."}
            </p>
          </div>
          <Link
            to="/student/goal"
            className="inline-flex w-full shrink-0 items-center justify-center rounded-[10px] bg-[#6D28D9] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] sm:w-auto"
          >
            {goal.verificationStatus === "rejected" ? "Revise personal goal" : "Review personal goal"}
          </Link>
        </div>
      ) : activeWindow ? (
        activeDaySubmission ? (
          <div className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-[#BBF7D0] bg-[#F0FDF4] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
              <div>
                <h2 className="font-heading text-[16px] leading-[22px] font-semibold text-[#110D1B]">
                  Day {activeWindow.dayNumber} ({activeWindow.activityDate}) submitted
                </h2>
                <p className="mt-0.5 text-[13px] leading-[18px] text-[#4A4358]">
                  Submitted at {formatIstDateTime(activeDaySubmission.submittedAt)} · Status:{" "}
                  {activeDaySubmission.status.replace("_", " ")}
                </p>
              </div>
            </div>
            <Link
              to={`/student/submissions/${activeDaySubmission.id}`}
              className="inline-flex w-full shrink-0 items-center justify-center rounded-[10px] border border-[#D3C6E6] bg-white px-4 py-2 text-[13px] font-semibold text-[#181322] transition-colors hover:bg-[#F9F7FD] sm:w-auto"
            >
              View / Edit Submission
            </Link>
          </div>
        ) : (
          <div className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-[#DDD6FE] bg-[#F2ECFD] px-5 py-4 sm:flex-row sm:items-center sm:px-6">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="font-heading text-[16px] leading-[22px] font-semibold text-[#110D1B]">
                  Day {activeWindow.dayNumber} submission window open
                </h2>
                <DeadlineCountdown closeAtIso={activeWindow.effectiveCloseAt} />
              </div>
              <p className="text-[13px] leading-[18px] text-[#4A4358]">
                Activity for Day {activeWindow.dayNumber} ({activeWindow.activityDate}) · Closes{" "}
                {formatIstDateTime(activeWindow.effectiveCloseAt)}
              </p>
            </div>
            <Link
              to="/student/submit"
              className="inline-flex w-full shrink-0 items-center justify-center rounded-[10px] bg-[#6D28D9] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#5B21B6] sm:w-auto"
            >
              Submit Day {activeWindow.dayNumber}
            </Link>
          </div>
        )
      ) : (
        <div className="flex flex-col items-start justify-between gap-4 rounded-[14px] border border-[#E7E0F0] bg-white px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-start gap-2.5">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
            <div>
              <h2 className="font-heading text-[15px] leading-[20px] font-semibold text-[#110D1B]">
                No submission window open right now
              </h2>
              <p className="mt-0.5 text-[13px] leading-[18px] text-[#625B70]">
                {nextWindow
                  ? `Next submission window (Day ${nextWindow.dayNumber}, activity ${nextWindow.activityDate}) opens at ${formatIstDateTime(nextWindow.submissionOpenAt)}.`
                  : "All scheduled submission windows have concluded or await coordinator schedule configuration."}
              </p>
            </div>
          </div>
          <Link
            to="/student/goal"
            className="inline-flex w-full shrink-0 items-center justify-center rounded-[10px] border border-[#E7E0F0] bg-white px-3.5 py-2 text-[12.5px] font-semibold text-[#181322] transition-colors hover:bg-[#F9F7FD] sm:w-auto"
          >
            View personal goal
          </Link>
        </div>
      )}

      {/* Challenge Overview KPI Row */}
      <section aria-label="Challenge overview" className="space-y-3">
        <h2 className="font-heading text-[17px] leading-[22px] font-bold tracking-[-0.015em] text-[#110D1B]">
          Challenge overview
        </h2>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-4 sm:p-5">
            <div>
              <p className="text-[12.5px] font-medium text-[#625B70]">Current streak</p>
              <p className="mt-1.5 font-heading text-[26px] leading-[32px] font-bold tracking-[-0.02em] text-[#110D1B] tabular-nums">
                {consistency.currentStreak} days
              </p>
            </div>
            <div className="mt-3 border-t border-[#F0ECF7] pt-2.5">
              <p className="text-[12px] text-[#625B70] tabular-nums">
                Longest streak: {consistency.longestStreak} days
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-4 sm:p-5">
            <div>
              <p className="text-[12.5px] font-medium text-[#625B70]">Submitted days</p>
              <p className="mt-1.5 font-heading text-[26px] leading-[32px] font-bold tracking-[-0.02em] text-[#110D1B] tabular-nums">
                {consistency.submittedDays} / {consistency.totalDays || 30}
              </p>
            </div>
            <div className="mt-3 space-y-2">
              <Progress value={consistency.submissionCompletionPercent} className="h-1.5 bg-[#EFEAF8]" />
              <p className="text-[12px] text-[#625B70] tabular-nums">
                {consistency.submissionCompletionPercent}% submitted
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-4 sm:p-5">
            <div>
              <p className="text-[12.5px] font-medium text-[#625B70]">Verified days</p>
              <p className="mt-1.5 font-heading text-[26px] leading-[32px] font-bold tracking-[-0.02em] text-[#110D1B] tabular-nums">
                {consistency.verifiedDays} / {consistency.totalDays || 30}
              </p>
            </div>
            <div className="mt-3 space-y-2">
              <Progress
                value={consistency.verifiedCompletionPercent}
                className="h-1.5 bg-[#EFEAF8]"
                indicatorClassName="bg-[#15803D]"
              />
              <p className="text-[12px] text-[#625B70] tabular-nums">
                {consistency.verifiedCompletionPercent}% verified · {consistency.pendingReviewDays}{" "}
                pending
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-4 sm:p-5">
            <p className="text-[12.5px] font-medium text-[#625B70]">Activity summary</p>
            <dl className="mt-2.5 space-y-1.5 text-[12.5px]">
              <div className="flex items-center justify-between">
                <dt className="text-[#4A4358]">Missed</dt>
                <dd className="font-bold text-[#110D1B] tabular-nums">{consistency.missedDays}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#4A4358]">Rejected</dt>
                <dd className="font-bold text-[#110D1B] tabular-nums">{consistency.rejectedDays}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-[#4A4358]">µLearn tasks</dt>
                <dd className="font-bold text-[#110D1B] tabular-nums">
                  {consistency.totalMulearnTasks}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Personal Goal + Announcements Two-Column Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-5 lg:col-span-8">
          <div>
            <div className="flex items-start justify-between gap-3">
              <p className="text-[12.5px] font-medium text-[#625B70]">30-day personal goal</p>
              {goal && <VerificationStatusBadge status={goal.verificationStatus} />}
            </div>
            <h2 className="mt-1.5 font-heading text-[18px] leading-[24px] font-bold text-[#110D1B]">
              {goal?.title ?? "No goal submitted yet"}
            </h2>
            <p className="mt-1 text-[13px] leading-[19px] text-[#625B70]">
              {goal
                ? goal.description
                : "Define what you will commit to every day across the 30-day programme."}
            </p>
            {goal?.reviewerRemarks && (
              <p className="mt-2 rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] px-3 py-2 text-[12px] text-[#4A4358]">
                <strong className="text-[#110D1B]">Reviewer remarks:</strong> {goal.reviewerRemarks}
              </p>
            )}
          </div>

          <div className="mt-4">
            <Link
              to="/student/goal"
              className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6]"
            >
              <span>Manage personal goal</span>
              <span
                aria-hidden="true"
                className="inline-block transition-transform duration-150 group-hover:translate-x-0.5"
              >
                →
              </span>
            </Link>
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 lg:col-span-4">
          <h2 className="font-heading text-[15px] leading-[20px] font-bold text-[#110D1B]">
            Announcements
          </h2>
          {announcements.length === 0 ? (
            <p className="mt-2 text-[13px] text-[#625B70]">No active announcements.</p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {announcements.slice(0, 3).map((a) => (
                <div key={a.id} className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3">
                  <p className="text-[13px] font-semibold text-[#181322]">{a.title}</p>
                  <p className="mt-0.5 text-[12px] leading-[17px] text-[#625B70]">{a.body}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Full-Width Monthly 30-Day Progress Calendar */}
      <StudentMonthlyCalendar
        days={consistency.days}
        submissionsByDay={submissionsByDay}
        statusLabel={statusPillLabel}
      />
    </div>
  );
}
