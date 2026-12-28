import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatInTimeZone } from "date-fns-tz";
import {
  ArrowLeft,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Pencil,
  Target,
} from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import {
  AttachmentPreview,
  type UnifiedAttachmentItem,
} from "@/components/shared/AttachmentPreview";
import { StatePanel } from "@/components/shared/StatePanel";
import { loadOfficialTaskCatalog, TaskHashtagInput } from "@/components/shared/TaskHashtagInput";
import {
  DayStatusBadge,
  EligibilityBadge,
  VerificationStatusBadge,
} from "@/components/shared/StatusBadge";
import type { CalendarSubmissionInfo } from "@/components/student/ConsistencyCalendar";
import {
  DayStatusDot,
  formatIstShortDateRange,
  MonthlyConsistencyGrid,
} from "@/components/student/MonthlyConsistencyGrid";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { updateSubmissionViaServer } from "@/services/mentor.service";
import { fetchSubmissionDetail, mapSubmissionDoc } from "@/services/submission.service";
import { DEFAULT_TIMEZONE } from "@shared/constants/programme";
import { formatIstDateTime, isWindowOpen } from "@shared/challenge-time";
import type { DayEvaluation } from "@shared/eligibility";
import type { DayCalendarStatus } from "@shared/types/domain";
import { parseHashtagInput } from "@shared/validation/schemas";

const DAY_STATUS_PILL_TEXT: Record<DayCalendarStatus, string> = {
  verified: "Verified",
  pending_review: "Pending review",
  rejected: "Rejected",
  missed: "Missed",
  window_open: "Window open",
  window_not_open: "Upcoming",
  upcoming: "Upcoming",
};

const DAY_STATUS_PILL_CLASS: Record<DayCalendarStatus, string> = {
  verified: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
  pending_review: "border-[#DDD6FE] bg-[#F3EEFC] text-[#6D28D9]",
  rejected: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  missed: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
  window_open: "border-[#8B5CF6] bg-[#F5F0FF] text-[#6D28D9]",
  window_not_open: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
  upcoming: "border-[#E7E0F0] bg-[#F6F4FA] text-[#4A4358]",
};

function formatCompactIstWindow(
  openIso: string,
  closeIso: string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const openDate = new Date(openIso);
  const closeInclusive = new Date(Date.parse(closeIso) - 60_000);
  const openDay = formatInTimeZone(openDate, timeZone, "d MMM");
  const closeDay = formatInTimeZone(closeInclusive, timeZone, "d MMM");
  const openTime = formatInTimeZone(openDate, timeZone, "HH:mm");
  const closeTime = formatInTimeZone(closeInclusive, timeZone, "HH:mm");
  if (openDay === closeDay) {
    return `${openDay} · ${openTime} – ${closeTime}`;
  }
  return `${openDay} ${openTime} – ${closeDay} ${closeTime}`;
}

function maskContactNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed.length <= 4) return trimmed;
  return `••••••${trimmed.slice(-4)}`;
}

export function CalendarPage() {
  const dash = useStudentDashboard();
  const [selectedDayNum, setSelectedDayNum] = useState<number | null>(null);

  const submissionsByDay = useMemo(() => {
    const map = new Map<number, CalendarSubmissionInfo>();
    for (const s of dash.data?.submissions ?? []) {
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
  }, [dash.data?.submissions]);

  if (dash.isLoading) return <Skeleton className="h-96 w-full rounded-[14px]" />;
  if (dash.isError || !dash.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load consistency calendar"
        description="Please retry."
        onRetry={() => void dash.refetch()}
      />
    );
  }

  const { challenge, consistency, activeWindow } = dash.data;
  const days = consistency.days;
  const defaultDay =
    activeWindow?.dayNumber ??
    days.find((d) => d.status === "window_open")?.dayNumber ??
    days[0]?.dayNumber ??
    null;
  const activeDayNumber = selectedDayNum ?? defaultDay;
  const selectedDay = days.find((d) => d.dayNumber === activeDayNumber) ?? days[0] ?? null;
  const selectedSub = selectedDay ? submissionsByDay.get(selectedDay.dayNumber) ?? null : null;

  const dateSpanLabel =
    challenge.activityStartDate && challenge.activityEndDate
      ? formatIstShortDateRange(
          challenge.activityStartDate,
          challenge.activityEndDate,
          challenge.timezone,
        )
      : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
          30-Day Consistency Calendar
        </h1>
        <p className="mt-1 text-[13.5px] leading-[19px] text-[#625B70]">
          View your daily activity, submission windows and review feedback.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-[#4A4358]">
          {dateSpanLabel && (
            <>
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#625B70]" aria-hidden="true" />
                <span>{dateSpanLabel}</span>
              </span>
              <span aria-hidden="true" className="text-[#D3C6E6]">
                |
              </span>
            </>
          )}
          <span className="inline-flex items-center gap-1.5">
            <Target className="h-3.5 w-3.5 text-[#625B70]" aria-hidden="true" />
            <span className="tabular-nums">
              {consistency.verifiedDays} of {consistency.totalDays || 30} days verified
            </span>
          </span>
        </div>
      </div>

      {days.length === 0 ? (
        <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-8 text-center text-sm text-[#625B70]">
          The 30-day calendar schedule will appear once programme dates are configured by µLearn SBC.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6 lg:col-span-8">
            <MonthlyConsistencyGrid
              days={days}
              selectedDayNumber={selectedDay?.dayNumber ?? null}
              onSelectDay={(day) => setSelectedDayNum(day.dayNumber)}
              splitHeaderControls
            />
          </div>

          <aside
            aria-label="Selected day details"
            className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6 lg:col-span-4"
          >
            {selectedDay ? (
              <div>
                <h2 className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-[#110D1B]">
                  Day {selectedDay.dayNumber}
                </h2>
                <p className="mt-0.5 text-[13px] text-[#625B70]">
                  {formatInTimeZone(
                    new Date(`${selectedDay.activityDate}T12:00:00Z`),
                    challenge.timezone,
                    "EEEE, d MMMM yyyy",
                  )}
                </p>

                <span
                  className={`mt-3 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${DAY_STATUS_PILL_CLASS[selectedDay.status]}`}
                >
                  <DayStatusDot status={selectedDay.status} />
                  <span>{DAY_STATUS_PILL_TEXT[selectedDay.status]}</span>
                </span>

                <div className="mt-5 space-y-4 border-t border-[#F0ECF7] pt-4 text-[13px]">
                  <div>
                    <p className="font-semibold text-[#181322]">Submission window (IST)</p>
                    <p className="mt-0.5 text-[#4A4358] tabular-nums">
                      {formatCompactIstWindow(
                        selectedDay.submissionOpenAt,
                        selectedDay.effectiveCloseAt,
                        challenge.timezone,
                      )}
                    </p>
                  </div>

                  <div>
                    <p className="font-semibold text-[#181322]">Daily activity</p>
                    {selectedSub ? (
                      <div className="mt-1 space-y-2 text-[#4A4358]">
                        <p className="whitespace-pre-wrap text-[#181322]">
                          {selectedSub.activityDescription}
                        </p>
                        {selectedSub.tasks.length > 0 && (
                          <p className="text-[12px] text-[#625B70]">
                            µLearn: {selectedSub.tasks.map((t) => t.title).join(", ")}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[12px]">
                          <a
                            href={selectedSub.linkedinPostUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#6D28D9] hover:underline"
                          >
                            LinkedIn post
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                          <Link
                            to={`/student/submissions/${selectedSub.id}`}
                            className="font-semibold text-[#6D28D9] hover:underline"
                          >
                            Inspect details →
                          </Link>
                        </div>
                      </div>
                    ) : selectedDay.status === "window_open" ? (
                      <div className="mt-1.5 space-y-2.5">
                        <p className="text-[#4A4358]">
                          Window is open now. Submit your daily goal progress before midnight IST.
                        </p>
                        <Link
                          to="/student/submit"
                          className="inline-flex items-center justify-center rounded-[10px] bg-[#6D28D9] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#5B21B6]"
                        >
                          Submit Day {selectedDay.dayNumber} →
                        </Link>
                      </div>
                    ) : (
                      <p className="mt-0.5 text-[#625B70]">No activity submitted yet.</p>
                    )}
                  </div>

                  <div>
                    <p className="font-semibold text-[#181322]">Review feedback</p>
                    <p className="mt-0.5 text-[#625B70]">
                      {selectedSub?.reviewerRemarks || "No feedback yet."}
                    </p>
                  </div>
                </div>

                <p className="mt-5 border-t border-[#F0ECF7] pt-3.5 text-[12px] italic text-[#898394]">
                  {selectedDay.status === "window_open"
                    ? "Submit before the window closes at 23:59 IST."
                    : selectedDay.status === "missed"
                      ? "Submission window closed with no entry recorded."
                      : selectedDay.status === "verified"
                        ? "Verified by µLearn SBC coordinator."
                        : selectedDay.status === "pending_review"
                          ? "Awaiting µLearn SBC coordinator review."
                          : "Submissions open the following day."}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[#625B70]">Select a day on the calendar to inspect details.</p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

export function SubmissionsHistoryPage() {
  const { data, isLoading, isError, error, refetch } = useStudentDashboard();

  if (isLoading) return <Skeleton className="h-80 w-full rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load submission history"
        description={error instanceof Error ? error.message : "Error"}
        onRetry={() => void refetch()}
      />
    );
  }

  const list = data.submissions;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Submission History</h1>
        <p className="text-sm text-[#625B70]">
          Complete record of your daily personal goal updates, µLearn tasks, and verification
          decisions.
        </p>
      </div>

      {list.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No daily submissions yet"
          description="Once your personal goal is approved and a submission window opens, your submitted activities will appear here."
        />
      ) : (
        <div className="space-y-3">
          {list.map((s) => (
            <div
              key={s.id}
              className="flex flex-col justify-between gap-4 rounded-[14px] border border-[#E7E0F0] bg-white p-5 transition-colors hover:border-[#D3C6E6] sm:flex-row sm:items-center sm:p-6"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="purple">Day {s.dayNumber}</Badge>
                  <VerificationStatusBadge status={s.status} />
                  <span className="text-xs text-[#898394] tabular-nums">
                    {formatIstDateTime(s.submittedAt)}
                  </span>
                </div>
                <p className="line-clamp-2 text-[14px] leading-[21px] text-[#181322] [overflow-wrap:anywhere]">
                  {s.activityDescription}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#625B70]">
                  <span className="truncate max-w-full [overflow-wrap:anywhere]">
                    µLearn Tasks: {s.muLearnTasks.map((t) => t.title).join(", ")}
                  </span>
                  {s.muLearnTasks.map((t) =>
                    t.taskHashtag ? (
                      <span
                        key={t.id}
                        className="inline-block rounded bg-[#F3EEFC] px-2 py-0.5 font-mono text-[11px] font-medium text-[#6D28D9]"
                      >
                        {t.taskHashtag}
                      </span>
                    ) : null
                  )}
                </div>
              </div>
              <Button asChild variant="outline" size="sm" className="w-full shrink-0 sm:w-auto">
                <Link to={`/student/submissions/${s.id}`}>Inspect</Link>
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, getAccessToken } = useAppAuth();
  const dash = useStudentDashboard();
  const queryClient = useQueryClient();

  const { data: sub, isLoading, isError, error, refetch } = useQuery({
    queryKey: queryKeys.student.submissionDetail(user?.id, id ?? ""),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !id) throw new Error("Missing submission identifier.");
      // Prefer cached submission from dashboard list to avoid redundant getDoc()
      const cached = dash.data?.submissions.find((s) => s.id === id);
      const detail = cached ?? (await fetchSubmissionDetail(db, id));
      if (!detail) throw new Error("Submission not found.");
      // Prefer embedded compact attachment metadata (0 extra evidence reads for B2 submissions)
      let evidence: UnifiedAttachmentItem[];
      if (detail.attachments.length > 0) {
        evidence = detail.attachments.map((att) => ({
          id: att.fileId,
          provider: att.provider,
          originalFilename: att.fileName,
          contentType: att.contentType,
          bytes: att.size,
        }));
      } else {
        const evDocs = await Promise.all(
          detail.evidenceIds.map((eid) => getDoc(doc(db, "evidence", eid)))
        );
        evidence = evDocs
          .filter((e) => e.exists())
          .map((e) => {
            const raw = e.data() as Record<string, unknown>;
            return {
              id: e.id,
              provider: raw["provider"] === "backblaze-b2" ? "backblaze-b2" : "cloudinary",
              originalFilename: String(raw["fileName"] ?? raw["originalFilename"] ?? "evidence"),
              contentType:
                typeof raw["contentType"] === "string" ? raw["contentType"] : undefined,
              format: typeof raw["format"] === "string" ? raw["format"] : undefined,
              bytes: Number(raw["size"] ?? raw["bytes"] ?? 0),
            };
          });
      }
      return { detail, evidence };
    },
    enabled: Boolean(id && user?.id),
    staleTime: QUERY_STALE_TIMES.STUDENT_SUBMISSIONS,
  });

  const [editing, setEditing] = useState(false);
  const [activityDescription, setActivityDescription] = useState("");
  const [learningSummary, setLearningSummary] = useState("");
  const [linkedinPostUrl, setLinkedinPostUrl] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [taskHashtag, setTaskHashtag] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sub?.detail) {
      setActivityDescription(sub.detail.activityDescription);
      setLearningSummary(sub.detail.learningSummary ?? "");
      setLinkedinPostUrl(sub.detail.linkedinPostUrl);
      setHashtagsText(sub.detail.declaredHashtags.join(" "));
      setTaskHashtag(sub.detail.muLearnTasks[0]?.taskHashtag ?? sub.detail.taskHashtag ?? "");
    }
  }, [sub?.detail]);

  if (isLoading || dash.isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (isError || !sub || !dash.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load submission"
        description={error instanceof Error ? error.message : "Not found"}
        onRetry={() => void refetch()}
      />
    );
  }

  const { detail, evidence } = sub;
  const daySchedule = dash.data.schedule.find((d) => d.id === detail.dayId) ?? null;
  const canEdit = Boolean(
    daySchedule && isWindowOpen(daySchedule, Date.now()) && detail.status !== "verified"
  );

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !dash.data) return;
    setSaving(true);
    try {
      const catalog = await loadOfficialTaskCatalog();
      const canonical = catalog.getCanonicalHashtag(taskHashtag);
      if (!canonical) {
        throw new Error(
          "Invalid µLearn task hashtag. Select a valid task hashtag from the official µLearn task list."
        );
      }
      const res = await updateSubmissionViaServer(getAccessToken, {
        submissionId: detail.id,
        activityDescription: activityDescription.trim(),
        learningSummary: learningSummary.trim(),
        linkedinPostUrl: linkedinPostUrl.trim(),
        declaredHashtags: parseHashtagInput(hashtagsText),
        tasks: detail.muLearnTasks.map((t, idx) => ({
          title: t.title,
          taskHashtag: idx === 0 ? canonical : t.taskHashtag || canonical,
          taskUrl: t.taskUrl ?? "",
          description: t.description ?? "",
        })),
        additionalEvidenceUrl: detail.additionalEvidenceUrl ?? "",
      });
      const updated = mapSubmissionDoc(String(res.submission["id"] ?? detail.id), res.submission);
      toast.success("Submission updated within open window.");
      setEditing(false);
      queryClient.setQueryData(
        queryKeys.student.submissions(user.id, dash.data.enrollmentId),
        (prev: typeof dash.data.submissions | undefined) =>
          (prev ?? []).map((s) => (s.id === updated.id ? updated : s))
      );
      queryClient.setQueryData(
        queryKeys.student.submissionDetail(user.id, updated.id),
        (prev: typeof sub | undefined) => (prev ? { ...prev, detail: updated } : prev)
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update submission.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/student/submissions">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Link>
          </Button>
          <div>
            <h1 className="font-heading text-2xl font-bold text-[#181322]">
              Day {detail.dayNumber} Submission
            </h1>
            <p className="text-xs text-[#625B70]">Activity date: {detail.activityDate}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <VerificationStatusBadge status={detail.status} />
          {canEdit && !editing && (
            <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit submission
            </Button>
          )}
        </div>
      </div>

      {detail.reviewerRemarks && (
        <Card className="border-[#E7E0F0] bg-[#F9F7FD]">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Administrator Remarks</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-[#181322]">{detail.reviewerRemarks}</CardContent>
        </Card>
      )}

      {editing ? (
        <Card>
          <CardHeader>
            <CardTitle>Edit Submission (Window Open)</CardTitle>
            <CardDescription>Revision history is preserved automatically.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="edit-act">Personal activity description</Label>
                <Textarea
                  id="edit-act"
                  value={activityDescription}
                  onChange={(e) => setActivityDescription(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-sum">Learning summary</Label>
                <Textarea
                  id="edit-sum"
                  value={learningSummary}
                  onChange={(e) => setLearningSummary(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-li">LinkedIn post URL</Label>
                <Input
                  id="edit-li"
                  type="url"
                  value={linkedinPostUrl}
                  onChange={(e) => setLinkedinPostUrl(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-tags">Declared programme hashtags</Label>
                <Input
                  id="edit-tags"
                  value={hashtagsText}
                  onChange={(e) => setHashtagsText(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-task-hashtag">Official µLearn task hashtag</Label>
                <TaskHashtagInput
                  id="edit-task-hashtag"
                  value={taskHashtag}
                  onChange={setTaskHashtag}
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" disabled={saving}>
                  {saving ? "Saving..." : "Save Changes"}
                </Button>
                <Button type="button" variant="outline" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Personal Goal Activity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm text-[#625B70]">
              <p className="whitespace-pre-wrap text-[#181322]">{detail.activityDescription}</p>
              {detail.learningSummary && (
                <div>
                  <p className="text-xs font-semibold text-[#181322]">Learning summary</p>
                  <p className="mt-1">{detail.learningSummary}</p>
                </div>
              )}
              <p className="text-xs text-[#898394]">
                Submitted: {formatIstDateTime(detail.submittedAt)}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">µLearn Tasks &amp; LinkedIn</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-[#181322]">Completed µLearn tasks</p>
                <ul className="mt-1.5 space-y-1.5">
                  {detail.muLearnTasks.map((t) => (
                    <li
                      key={t.id}
                      className="flex items-center justify-between rounded-lg border border-[#E7E0F0] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[#181322]">{t.title}</span>
                      {t.taskUrl && (
                        <a
                          href={t.taskUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline"
                        >
                          Link <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="text-xs font-semibold text-[#181322]">LinkedIn Post</p>
                <a
                  href={detail.linkedinPostUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-xs text-[#6D28D9] hover:underline break-all"
                >
                  {detail.linkedinPostUrl}
                  <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {detail.declaredHashtags.map((tag) => (
                    <Badge key={tag} variant="purple">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </div>

              {evidence.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-[#181322]">
                    Attached Private Evidence
                  </p>
                  <div className="mt-1.5 space-y-2">
                    {evidence.map((ev) => (
                      <AttachmentPreview
                        key={ev.id}
                        item={ev}
                        getAccessToken={getAccessToken}
                      />
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {detail.revisions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revision History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-[#625B70]">
            {detail.revisions.map((r) => (
              <div key={r.version} className="rounded-lg border border-[#E7E0F0] p-3">
                <p className="font-semibold text-[#181322]">
                  Version {r.version} · {formatIstDateTime(r.editedAt)}
                </p>
                <p className="mt-1 line-clamp-2">{r.activityDescription}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { user, studentProfile } = useAppAuth();
  const dash = useStudentDashboard();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [modalDay, setModalDay] = useState<DayEvaluation | null>(null);

  const submissionsByDay = useMemo(() => {
    const map = new Map<number, CalendarSubmissionInfo>();
    for (const s of dash.data?.submissions ?? []) {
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
  }, [dash.data?.submissions]);

  if (dash.isLoading) return <Skeleton className="h-96 w-full rounded-[14px]" />;
  if (dash.isError || !dash.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load profile"
        description="Please retry."
        onRetry={() => void dash.refetch()}
      />
    );
  }

  const { goal, consistency, submissions, activeWindow } = dash.data;
  const maskedContact = maskContactNumber(studentProfile?.contactNumber);
  const selectedModalSub = modalDay ? submissionsByDay.get(modalDay.dayNumber) ?? null : null;
  const highlightDayNumber =
    modalDay?.dayNumber ??
    activeWindow?.dayNumber ??
    consistency.days.find((d) => d.status === "window_open")?.dayNumber ??
    consistency.days[0]?.dayNumber ??
    null;

  return (
    <div className="space-y-4">
      <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
        Profile
      </h1>

      {/* Identity Header Card */}
      <div className="flex flex-col justify-between gap-5 rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
          <Avatar className="h-16 w-16 shrink-0 sm:h-[72px] sm:w-[72px]">
            {user?.avatarUrl ? (
              <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Student"} />
            ) : null}
            <AvatarFallback className="text-xl font-semibold">
              {getInitials(user?.fullName)}
            </AvatarFallback>
          </Avatar>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="font-heading text-[20px] leading-[26px] font-bold text-[#110D1B]">
                {user?.fullName || "Participant"}
              </h2>
              <EligibilityBadge status={consistency.eligibilityStatus} />
            </div>
            <p className="text-[13.5px] text-[#4A4358]">
              {studentProfile?.department} · Division {studentProfile?.division}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-0.5 text-[12.5px] text-[#4A4358]">
              <span>
                <strong className="font-semibold text-[#181322]">µ-ID:</strong>{" "}
                {studentProfile?.muId}
              </span>
              {maskedContact && (
                <>
                  <span aria-hidden="true" className="hidden text-[#D3C6E6] sm:inline">
                    |
                  </span>
                  <span>
                    <strong className="font-semibold text-[#181322]">Contact:</strong>{" "}
                    {maskedContact}
                  </span>
                </>
              )}
              {studentProfile?.linkedinUrl && (
                <>
                  <span aria-hidden="true" className="hidden text-[#D3C6E6] sm:inline">
                    |
                  </span>
                  <a
                    href={studentProfile.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[#6D28D9] hover:underline"
                  >
                    LinkedIn profile
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        <Link
          to="/student/profile/edit"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 self-start rounded-[10px] border border-[#E7E0F0] bg-white px-3.5 py-2 text-[13px] font-medium text-[#181322] transition-colors hover:bg-[#F9F7FD] sm:self-center"
        >
          <Pencil className="h-3.5 w-3.5 text-[#4A4358]" aria-hidden="true" />
          <span>Edit details</span>
        </Link>
      </div>

      {/* 6-Metric Summary Bar */}
      <div className="grid grid-cols-2 gap-4 rounded-[14px] border border-[#E7E0F0] bg-white px-5 py-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Current streak", val: `${consistency.currentStreak} days` },
          { label: "Longest streak", val: `${consistency.longestStreak} days` },
          { label: "Submitted", val: `${consistency.submittedDays}/${consistency.totalDays || 30}` },
          { label: "Verified", val: `${consistency.verifiedDays}/${consistency.totalDays || 30}` },
          { label: "Missed days", val: `${consistency.missedDays}` },
          { label: "µLearn tasks", val: `${consistency.totalMulearnTasks}` },
        ].map((m) => (
          <div key={m.label}>
            <p className="text-[12px] font-medium text-[#625B70]">{m.label}</p>
            <p className="mt-1 font-heading text-[20px] leading-[26px] font-bold text-[#110D1B] tabular-nums">
              {m.val}
            </p>
          </div>
        ))}
      </div>

      {/* Lower Two-Column Split: 30-Day Calendar (Left) + Personal Goal & Activity Timeline (Right) */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6 lg:col-span-7">
          <h2 className="mb-3 font-heading text-[16px] leading-[22px] font-bold text-[#110D1B]">
            30-day consistency calendar
          </h2>
          {consistency.days.length === 0 ? (
            <div className="rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-6 text-center text-sm text-[#625B70]">
              The 30-day calendar schedule will appear once programme dates are configured by µLearn SBC.
            </div>
          ) : (
            <MonthlyConsistencyGrid
              days={consistency.days}
              selectedDayNumber={highlightDayNumber}
              onSelectDay={(day) => setModalDay(day)}
              compact
            />
          )}
        </div>

        <div className="space-y-4 lg:col-span-5">
          {/* Personal Goal Summary Card */}
          <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-[15px] leading-[20px] font-bold text-[#110D1B]">
                Personal goal
              </h2>
              {goal && <VerificationStatusBadge status={goal.verificationStatus} />}
            </div>

            <p className="mt-2.5 font-heading text-[18px] leading-[24px] font-bold text-[#110D1B]">
              {goal?.title ?? "No goal submitted"}
            </p>
            {goal?.description && (
              <p className="mt-1 text-[13px] leading-[19px] text-[#625B70]">{goal.description}</p>
            )}

            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between text-[12px]">
                <span className="text-[#4A4358]">Verified completion progress</span>
                <span className="font-semibold text-[#110D1B] tabular-nums">
                  {consistency.verifiedCompletionPercent}%
                </span>
              </div>
              <Progress
                value={consistency.verifiedCompletionPercent}
                className="h-1.5 bg-[#EFEAF8]"
              />
              <p className="pt-0.5 text-[12px] text-[#625B70] tabular-nums">
                {consistency.verifiedDays} of {consistency.totalDays || 30} days verified
              </p>
            </div>

            <div className="mt-3.5">
              <Link
                to="/student/goal"
                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] hover:underline"
              >
                <span>View personal goal</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Activity Timeline Card */}
          <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6">
            <h2 className="font-heading text-[15px] leading-[20px] font-bold text-[#110D1B]">
              Activity timeline
            </h2>

            {submissions.length === 0 ? (
              <div className="mt-2.5 space-y-1.5">
                <p className="text-[13.5px] font-medium text-[#181322]">
                  No daily activities logged yet.
                </p>
                <p className="text-[12.5px] leading-[18px] text-[#625B70]">
                  Your activity history is retained even if your streak breaks.
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-2.5">
                {submissions.map((s) => {
                  const open = expandedId === s.id;
                  return (
                    <div key={s.id} className="rounded-xl border border-[#E7E0F0] bg-white">
                      <button
                        type="button"
                        onClick={() => setExpandedId(open ? null : s.id)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2.5 p-3.5 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="purple">Day {s.dayNumber}</Badge>
                          <VerificationStatusBadge status={s.status} />
                          <span className="text-[13px] font-medium text-[#181322]">
                            {s.muLearnTasks[0]?.title ?? "µLearn Task"}
                          </span>
                        </div>
                        {open ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-[#625B70]" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#625B70]" aria-hidden="true" />
                        )}
                      </button>
                      {open && (
                        <div className="space-y-2.5 border-t border-[#E7E0F0] bg-[#F9F7FD] p-3.5 text-[12.5px] text-[#625B70]">
                          <p className="whitespace-pre-wrap text-[#181322]">
                            {s.activityDescription}
                          </p>
                          <div>
                            <p className="text-[11.5px] font-semibold text-[#181322]">
                              µLearn Tasks
                            </p>
                            <ul className="mt-1 list-disc pl-4 text-[12px]">
                              {s.muLearnTasks.map((t) => (
                                <li key={t.id}>{t.title}</li>
                              ))}
                            </ul>
                          </div>
                          <div className="flex flex-wrap items-center gap-3 text-[12px]">
                            <a
                              href={s.linkedinPostUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline"
                            >
                              LinkedIn Post <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                            <span>{s.declaredHashtags.join(" ")}</span>
                          </div>
                          {s.reviewerRemarks && (
                            <p className="rounded-md border border-[#E7E0F0] bg-white p-2.5 text-[12px]">
                              <strong className="text-[#181322]">Reviewer feedback:</strong>{" "}
                              {s.reviewerRemarks}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Day Detail Dialog when clicking a day inside Profile's 30-day calendar */}
      <Dialog open={Boolean(modalDay)} onOpenChange={(o) => !o && setModalDay(null)}>
        <DialogContent>
          {modalDay && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-2 pr-6">
                  <DialogTitle>
                    Day {modalDay.dayNumber} · {modalDay.activityDate}
                  </DialogTitle>
                  <DayStatusBadge status={modalDay.status} />
                </div>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3 text-xs text-[#625B70]">
                  <p>
                    <strong className="text-[#181322]">Submission opens:</strong>{" "}
                    {formatIstDateTime(modalDay.submissionOpenAt)}
                  </p>
                  <p className="mt-1">
                    <strong className="text-[#181322]">Submission closes:</strong>{" "}
                    {formatIstDateTime(modalDay.effectiveCloseAt)}
                  </p>
                </div>

                {selectedModalSub ? (
                  <div className="space-y-3">
                    <div>
                      <h4 className="font-semibold text-[#181322]">Personal goal activity</h4>
                      <p className="mt-1 whitespace-pre-wrap text-[#625B70]">
                        {selectedModalSub.activityDescription}
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-[#181322]">µLearn tasks</h4>
                      <ul className="mt-1 list-disc pl-5 text-[#625B70]">
                        {selectedModalSub.tasks.map((t) => (
                          <li key={t.id}>{t.title}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-[#181322]">LinkedIn update</h4>
                      <a
                        href={selectedModalSub.linkedinPostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 break-all text-[#6D28D9] hover:underline"
                      >
                        {selectedModalSub.linkedinPostUrl}
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                    <div className="pt-2">
                      <Button asChild size="sm">
                        <Link to={`/student/submissions/${selectedModalSub.id}`}>
                          View full submission details
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : modalDay.status === "window_open" ? (
                  <div className="space-y-3">
                    <p className="text-[#625B70]">
                      The submission window for Day {modalDay.dayNumber} is currently open.
                    </p>
                    <Button asChild>
                      <Link to="/student/submit">Submit Day {modalDay.dayNumber} Activity</Link>
                    </Button>
                  </div>
                ) : modalDay.status === "missed" ? (
                  <p className="text-[#B91C1C]">
                    No submission was received before the window closed. Under strict 30-day
                    consistency rules, this day is recorded as missed.
                  </p>
                ) : (
                  <p className="text-[#625B70]">
                    This challenge day is not yet open for submission.
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
