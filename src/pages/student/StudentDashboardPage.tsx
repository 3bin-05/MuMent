import { useMemo } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Clock,
  FilePlus2,
  Megaphone,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { DeadlineCountdown } from "@/components/shared/DeadlineCountdown";
import { StatePanel } from "@/components/shared/StatePanel";
import {
  EligibilityBadge,
  VerificationStatusBadge,
} from "@/components/shared/StatusBadge";
import {
  ConsistencyCalendar,
  type CalendarSubmissionInfo,
} from "@/components/student/ConsistencyCalendar";
import { BrokenStreakBanner } from "@/components/student/BrokenStreakBanner";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { formatIstDateTime } from "@shared/challenge-time";
import { getServerClockOffsetMs } from "@/lib/api";

export function StudentDashboardPage() {
  const { user } = useAppAuth();
  const { data, isLoading, isError, error, refetch } = useStudentDashboard();

  const submissionsByDay = useMemo(() => {
    const map = new Map<number, CalendarSubmissionInfo>();
    if (!data) return map;
    for (const item of data.recentSubmissions) {
      map.set(item.submission.dayNumber, {
        id: item.submission.id,
        dayNumber: item.submission.dayNumber,
        activityDescription: item.submission.activityDescription,
        linkedinPostUrl: item.submission.linkedinPostUrl,
        declaredHashtags: JSON.parse(item.submission.declaredHashtagsJson) as string[],
        verificationStatus: item.submission.verificationStatus,
        reviewerRemarks: item.submission.reviewerRemarks,
        submittedAt: item.submission.submittedAt,
        tasks: item.tasks,
      });
    }
    return map;
  }, [data]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load your student dashboard"
        description={error instanceof Error ? error.message : "Database or network error."}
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
    recentSubmissions,
    notifications,
    announcements,
  } = data;

  const missedDayObj = consistency.firstMissedDay
    ? consistency.days.find((d) => d.dayNumber === consistency.firstMissedDay)
    : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#E7E0F0] bg-white p-5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3.5">
          <Avatar className="h-12 w-12">
            {user?.avatarUrl ? (
              <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Participant"} />
            ) : null}
            <AvatarFallback>{getInitials(user?.fullName)}</AvatarFallback>
          </Avatar>
          <div>
            <p className="text-xs font-medium text-[#625B70]">
              {challenge.name} ·{" "}
              {currentProgrammeDay > 0 && currentProgrammeDay <= challenge.durationDays
                ? `Day ${currentProgrammeDay} / ${challenge.durationDays}`
                : currentProgrammeDay > challenge.durationDays
                  ? "Activity phase concluded"
                  : "Pre-challenge"}
            </p>
            <h1 className="font-heading text-xl font-bold text-[#181322]">
              Welcome back, {user?.fullName || "Participant"}
            </h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <EligibilityBadge status={consistency.eligibilityStatus} />
          <Button asChild variant="outline" size="sm">
            <Link to="/student/notifications">
              <Bell className="h-4 w-4" aria-hidden="true" />
              Notifications
            </Link>
          </Button>
        </div>
      </div>

      {/* Broken Streak Banner if disqualified */}
      {consistency.eligibilityStatus === "disqualified" && (
        <BrokenStreakBanner
          missedDay={missedDayObj}
          longestStreak={consistency.longestStreak}
          allowContinuedSubmissions={challenge.config.allowDisqualifiedSubmissions}
        />
      )}

      {/* Primary Daily Action */}
      <Card className="border-[#DDD6FE] bg-white">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                Daily Submission Action
              </p>
              <CardTitle className="mt-1 text-xl">
                {!goal
                  ? "Set your 30-day personal goal first"
                  : goal.verificationStatus !== "approved"
                    ? "Daily submissions unlock after goal approval"
                    : activeWindow
                      ? `Day ${activeWindow.dayNumber} Submission Window Open`
                      : "No submission window open right now"}
              </CardTitle>
            </div>
            {activeWindow && !activeDaySubmission && goal?.verificationStatus === "approved" && (
              <DeadlineCountdown
                closeAtIso={activeWindow.effectiveCloseAt}
                serverOffsetMs={getServerClockOffsetMs()}
              />
            )}
          </div>
        </CardHeader>
        <CardContent>
          {!goal ? (
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <p className="text-sm text-[#625B70]">
                Define your 30-day personal goal and submit it for µLearn SBC review before daily
                submissions begin.
              </p>
              <Button asChild>
                <Link to="/student/goal">
                  <Target className="h-4 w-4" aria-hidden="true" />
                  Create Personal Goal
                </Link>
              </Button>
            </div>
          ) : goal.verificationStatus !== "approved" ? (
            <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
              <p className="text-sm text-[#625B70]">
                {goal.verificationStatus === "rejected"
                  ? `Your goal was rejected: "${goal.reviewerRemarks ?? "Please revise."}" Update and resubmit it.`
                  : "Your personal goal is awaiting administrator verification by µLearn SBC."}
              </p>
              <Button asChild variant="outline">
                <Link to="/student/goal">Review Personal Goal</Link>
              </Button>
            </div>
          ) : activeWindow ? (
            activeDaySubmission ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-4 sm:flex-row sm:items-center">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#181322]">
                      Day {activeWindow.dayNumber} ({activeWindow.activityDate}) submitted
                    </p>
                    <p className="text-xs text-[#625B70]">
                      Submitted at {formatIstDateTime(activeDaySubmission.submittedAt)} · Status:{" "}
                      {activeDaySubmission.verificationStatus.replace("_", " ")}
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to={`/student/submissions/${activeDaySubmission.id}`}>
                    View / Edit Submission
                  </Link>
                </Button>
              </div>
            ) : (
              <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
                <div className="text-sm text-[#625B70]">
                  <p>
                    Reporting activity for{" "}
                    <strong className="text-[#181322]">
                      Day {activeWindow.dayNumber} ({activeWindow.activityDate})
                    </strong>
                    .
                  </p>
                  <p className="mt-1 text-xs">
                    Opens: {formatIstDateTime(activeWindow.submissionOpenAt)} · Closes:{" "}
                    {formatIstDateTime(activeWindow.effectiveCloseAt)}
                  </p>
                </div>
                <Button asChild size="lg">
                  <Link to="/student/submit">
                    <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                    Submit Day {activeWindow.dayNumber}
                  </Link>
                </Button>
              </div>
            )
          ) : (
            <div className="flex items-center gap-2.5 text-sm text-[#625B70]">
              <Clock className="h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
              <span>
                {nextWindow
                  ? `Next submission window (Day ${nextWindow.dayNumber}, activity ${nextWindow.activityDate}) opens at ${formatIstDateTime(nextWindow.submissionOpenAt)}.`
                  : "All scheduled submission windows have concluded or await coordinator schedule configuration."}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Progress Metrics — keeping Submitted and Verified strictly distinct */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Current Streak / Longest</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {consistency.currentStreak} / {consistency.longestStreak} days
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#625B70]">
            Uninterrupted submission consistency
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Submitted Days</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {consistency.submittedDays} / {consistency.totalDays || 30}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Progress value={consistency.submissionCompletionPercent} />
            <p className="text-xs text-[#625B70] tabular-nums">
              {consistency.submissionCompletionPercent}% submitted
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Verified Days</CardDescription>
            <CardTitle className="text-2xl tabular-nums text-[#15803D]">
              {consistency.verifiedDays} / {consistency.totalDays || 30}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <Progress
              value={consistency.verifiedCompletionPercent}
              indicatorClassName="bg-[#15803D]"
            />
            <p className="text-xs text-[#625B70] tabular-nums">
              {consistency.verifiedCompletionPercent}% verified · {consistency.pendingReviewDays}{" "}
              pending
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Missed / Rejected / µLearn Tasks</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {consistency.missedDays} / {consistency.rejectedDays} / {consistency.totalMulearnTasks}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#625B70]">
            Missed days · Rejected · Tasks reported
          </CardContent>
        </Card>
      </div>

      {/* Personal Goal Card & Announcements */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardDescription>30-Day Personal Goal</CardDescription>
              <CardTitle className="mt-1">{goal?.title ?? "No goal submitted yet"}</CardTitle>
            </div>
            {goal && <VerificationStatusBadge status={goal.verificationStatus} />}
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-[#625B70]">
            {goal ? (
              <>
                <p>{goal.description}</p>
                <p className="text-xs">
                  <strong className="text-[#181322]">Expected 30-day outcome:</strong>{" "}
                  {goal.expectedOutcome}
                </p>
                {goal.reviewerRemarks && (
                  <div className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3 text-xs">
                    <strong className="text-[#181322]">Reviewer remarks:</strong>{" "}
                    {goal.reviewerRemarks}
                  </div>
                )}
              </>
            ) : (
              <p>Define what you will commit to every day across the 30-day programme.</p>
            )}
            <Button asChild variant="outline" size="sm">
              <Link to="/student/goal">Manage Personal Goal</Link>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#6D28D9]">
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              <CardTitle className="text-base">Announcements</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {announcements.length === 0 ? (
              <p className="text-xs text-[#898394]">No active programme announcements.</p>
            ) : (
              announcements.map((a) => (
                <div key={a.id} className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3">
                  <p className="font-semibold text-[#181322]">{a.title}</p>
                  <p className="mt-1 text-xs text-[#625B70]">{a.body}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* 30-Day Calendar */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>30-Day Consistency Calendar</CardTitle>
            <CardDescription>Click any day to inspect its window and submission details.</CardDescription>
          </div>
          <Button asChild variant="ghost" size="sm">
            <Link to="/student/calendar">
              Expand
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <ConsistencyCalendar days={consistency.days} submissionsByDay={submissionsByDay} />
        </CardContent>
      </Card>

      {/* Recent Activity & Notifications */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent Submissions</CardTitle>
            <Button asChild variant="link" size="sm">
              <Link to="/student/submissions">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentSubmissions.length === 0 ? (
              <p className="text-sm text-[#898394]">No daily submissions recorded yet.</p>
            ) : (
              recentSubmissions.slice(0, 5).map(({ submission, tasks }) => (
                <Link
                  key={submission.id}
                  to={`/student/submissions/${submission.id}`}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[#E7E0F0] p-3 hover:bg-[#F9F7FD]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#181322]">
                      Day {submission.dayNumber} · {tasks[0]?.title ?? "µLearn Task"}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-[#625B70]">
                      {submission.activityDescription}
                    </p>
                  </div>
                  <VerificationStatusBadge status={submission.verificationStatus} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent Notifications</CardTitle>
            <Button asChild variant="link" size="sm">
              <Link to="/student/notifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {notifications.length === 0 ? (
              <p className="text-sm text-[#898394]">No notifications yet.</p>
            ) : (
              notifications.slice(0, 5).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-3 ${
                    n.isRead ? "border-[#E7E0F0] bg-white" : "border-[#DDD6FE] bg-[#F9F7FD]"
                  }`}
                >
                  <p className="text-sm font-semibold text-[#181322]">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[#625B70]">{n.message}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
