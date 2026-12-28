import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Check,
  CheckCircle2,
  Copy,
  Plus,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { DeadlineCountdown } from "@/components/shared/DeadlineCountdown";
import { EvidenceDropzone } from "@/components/shared/EvidenceDropzone";
import { StatePanel } from "@/components/shared/StatePanel";
import { loadOfficialTaskCatalog, TaskHashtagInput } from "@/components/shared/TaskHashtagInput";
import { useFileUpload } from "@/hooks/useFileUpload";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { queryKeys } from "@/lib/queryKeys";
import {
  clearSubmissionDraft,
  loadSubmissionDraft,
  saveSubmissionDraft,
} from "@/services/draftStorage";
import { createSubmissionViaServer } from "@/services/mentor.service";
import { mapSubmissionDoc } from "@/services/submission.service";
import { formatIstDateTime } from "@shared/challenge-time";
import { parseHashtagInput, hasAllRequiredHashtags } from "@shared/validation/schemas";

interface TaskDraft {
  title: string;
  taskHashtag: string;
  taskUrl: string;
  description: string;
}

export function DailySubmitPage() {
  const { user, getAccessToken } = useAppAuth();
  const { data, isLoading, isError, error, refetch } = useStudentDashboard();
  const queryClient = useQueryClient();

  const [activityDescription, setActivityDescription] = useState("");
  const [learningSummary, setLearningSummary] = useState("");
  const [linkedinPostUrl, setLinkedinPostUrl] = useState("");
  const [declaredHashtagsText, setDeclaredHashtagsText] = useState("");
  const [tasks, setTasks] = useState<TaskDraft[]>([
    { title: "", taskHashtag: "", taskUrl: "", description: "" },
  ]);
  const [additionalEvidenceUrl, setAdditionalEvidenceUrl] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [copiedTags, setCopiedTags] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedResult, setConfirmedResult] = useState<{
    id: string;
    dayNumber: number;
    confirmedAt: string;
  } | null>(null);

  const activeWindow = data?.activeWindow ?? null;
  const activeDaySubmission = data?.activeDaySubmission ?? null;
  const goal = data?.goal ?? null;
  const challenge = data?.challenge ?? null;

  const fileUpload = useFileUpload({
    getIdToken: getAccessToken,
    category: "daily-task",
    challengeId: challenge?.id,
    dayId: activeWindow?.id,
    submissionId:
      data?.enrollmentId && activeWindow
        ? `${data.enrollmentId}_day_${String(activeWindow.dayNumber).padStart(2, "0")}`
        : undefined,
    onSuccess: () => {
      toast.success("Supporting evidence verified and stored privately on Backblaze B2.");
    },
  });

  useEffect(() => {
    if (!user?.id || !activeWindow?.id || activeDaySubmission) return;
    const saved = loadSubmissionDraft(user.id, activeWindow.id);
    if (saved) {
      setActivityDescription(saved.activityDescription);
      setLearningSummary(saved.learningSummary);
      setLinkedinPostUrl(saved.linkedinPostUrl);
      setDeclaredHashtagsText(saved.declaredHashtagsText);
      if (saved.tasks.length > 0) {
        setTasks(
          saved.tasks.map((t) => ({
            title: t.title,
            taskHashtag:
              "taskHashtag" in t && typeof t.taskHashtag === "string" ? t.taskHashtag : "",
            taskUrl: t.taskUrl,
            description: t.description,
          }))
        );
      }
      setAdditionalEvidenceUrl(saved.additionalEvidenceUrl);
    } else if (challenge) {
      setDeclaredHashtagsText(challenge.requiredHashtags.join(" "));
    }
  }, [user?.id, activeWindow?.id, activeDaySubmission, challenge]);

  useEffect(() => {
    if (!user?.id || !activeWindow?.id || activeDaySubmission || confirmedResult) return;
    saveSubmissionDraft(user.id, activeWindow.id, {
      activityDescription,
      learningSummary,
      linkedinPostUrl,
      declaredHashtagsText,
      tasks,
      additionalEvidenceUrl,
      savedAt: new Date().toISOString(),
    });
  }, [
    user?.id,
    activeWindow?.id,
    activeDaySubmission,
    confirmedResult,
    activityDescription,
    learningSummary,
    linkedinPostUrl,
    declaredHashtagsText,
    tasks,
    additionalEvidenceUrl,
  ]);

  if (isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load submission window"
        description={error instanceof Error ? error.message : "Service unavailable."}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!goal || goal.verificationStatus !== "approved") {
    return (
      <StatePanel
        variant="info"
        title={
          goal?.verificationStatus === "rejected"
            ? "Personal goal needs revision"
            : "Personal goal approval required"
        }
        description="Daily submissions unlock only after µLearn SBC verifies and approves your 30-day personal goal."
        action={
          <Button asChild>
            <Link to="/student/goal">Go to Personal Goal</Link>
          </Button>
        }
      />
    );
  }

  if (
    data.consistency.eligibilityStatus === "disqualified" &&
    !challenge?.config.allowDisqualifiedSubmissions
  ) {
    return (
      <StatePanel
        variant="error"
        title="Submissions closed after missed consistency window"
        description="Your consistency streak ended on a missed challenge day, and continued submissions are disabled for this cohort."
        action={
          <Button asChild variant="outline">
            <Link to="/student/profile">View Activity History</Link>
          </Button>
        }
      />
    );
  }

  if (!activeWindow) {
    return (
      <StatePanel
        variant="info"
        title="Submission window is currently closed"
        description={
          data.nextWindow
            ? `Next window opens for Day ${data.nextWindow.dayNumber} (activity ${data.nextWindow.activityDate}) on ${formatIstDateTime(data.nextWindow.submissionOpenAt)}.`
            : "There is no active submission window right now."
        }
        action={
          <Button asChild variant="outline">
            <Link to="/student/dashboard">Back to Dashboard</Link>
          </Button>
        }
      />
    );
  }

  if (activeDaySubmission || confirmedResult) {
    const subId = confirmedResult?.id ?? activeDaySubmission!.id;
    const dayNum = confirmedResult?.dayNumber ?? activeDaySubmission!.dayNumber;
    return (
      <Card className="border-[#BBF7D0] bg-[#F0FDF4]">
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            <CardTitle>Day {dayNum} Submission Committed</CardTitle>
          </div>
          <CardDescription className="text-[#181322]">
            Your submission has been acknowledged by Cloud Firestore and is awaiting µLearn SBC
            manual verification.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-[#625B70]">
          <p>
            <strong className="text-[#181322]">Submission ID:</strong>{" "}
            <code className="text-xs">{subId}</code>
          </p>
          <p>
            <strong className="text-[#181322]">Confirmed at:</strong>{" "}
            {formatIstDateTime(confirmedResult?.confirmedAt ?? activeDaySubmission!.submittedAt)}
          </p>
          <div className="flex flex-wrap gap-3">
            <Button asChild>
              <Link to={`/student/submissions/${subId}`}>View / Edit Submission</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/student/dashboard">Return to Dashboard</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  const requiredHashtags = challenge?.requiredHashtags ?? [];

  const handleCopyHashtags = async () => {
    try {
      await navigator.clipboard.writeText(requiredHashtags.join(" "));
      setCopiedTags(true);
      window.setTimeout(() => setCopiedTags(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !challenge) return;
    if (fileUpload.isBusy) {
      setSubmitError("Please wait for your attachment upload and verification to finish.");
      return;
    }
    setSubmitError(null);

    const declaredHashtags = parseHashtagInput(declaredHashtagsText);
    if (!hasAllRequiredHashtags(declaredHashtags, requiredHashtags)) {
      setSubmitError(
        `Please include all required programme hashtags: ${requiredHashtags.join(" ")}`
      );
      return;
    }

    const nonEmptyTasks = tasks
      .map((t) => ({
        title: t.title.trim(),
        taskHashtag: t.taskHashtag.trim(),
        taskUrl: t.taskUrl.trim(),
        description: t.description.trim(),
      }))
      .filter((t) => t.title.length > 0 || t.taskHashtag.length > 0);

    if (nonEmptyTasks.length === 0) {
      setSubmitError("Add at least one completed µLearn dashboard task with its official hashtag.");
      return;
    }

    // Validate EVERY submitted task hashtag against the official CSV-derived catalog before sending
    let catalog;
    try {
      catalog = await loadOfficialTaskCatalog();
    } catch {
      setSubmitError("Official µLearn task catalog could not be loaded. Please refresh and retry.");
      return;
    }

    const validatedTasks: TaskDraft[] = [];
    for (const t of nonEmptyTasks) {
      if (!t.title) {
        setSubmitError("Each µLearn task must include a title.");
        return;
      }
      const canonical = catalog.getCanonicalHashtag(t.taskHashtag);
      if (!canonical) {
        setSubmitError(
          "Invalid µLearn task hashtag. Select a valid task hashtag from the official µLearn task list."
        );
        return;
      }
      validatedTasks.push({
        ...t,
        taskHashtag: canonical,
      });
    }

    setSubmitting(true);
    try {
      const response = await createSubmissionViaServer(getAccessToken, {
        challengeId: challenge.id,
        activityDescription: activityDescription.trim(),
        learningSummary: learningSummary.trim(),
        linkedinPostUrl: linkedinPostUrl.trim(),
        declaredHashtags,
        tasks: validatedTasks,
        evidenceFileId: fileUpload.attachment?.fileId ?? null,
        additionalEvidenceUrl: additionalEvidenceUrl.trim(),
      });

      const rawSub = response.submission;
      const committed = mapSubmissionDoc(String(rawSub["id"] ?? ""), rawSub, false);

      clearSubmissionDraft(user.id, activeWindow.id);
      setConfirmedResult({
        id: committed.id,
        dayNumber: committed.dayNumber,
        confirmedAt: committed.submittedAt,
      });
      // Directly update cached submissions list without immediately re-reading all 30 records
      queryClient.setQueryData(
        queryKeys.student.submissions(user.id, data.enrollmentId),
        (prev: typeof data.submissions | undefined) => {
          const list = prev ?? [];
          const withoutDup = list.filter((s) => s.id !== committed.id);
          return [committed, ...withoutDup].sort((a, b) => b.dayNumber - a.dayNumber);
        }
      );
      queryClient.setQueryData(
        queryKeys.student.submissionDetail(user.id, committed.id),
        committed
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.student.notifications(user.id),
      });
      toast.success(`Day ${committed.dayNumber} submission confirmed!`);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Network or server error occurred. Your local draft is preserved."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-xl border border-[#DDD6FE] bg-white p-5 sm:flex-row sm:items-center">
        <div>
          <Badge variant="purple">
            Day {activeWindow.dayNumber} · Activity Date {activeWindow.activityDate}
          </Badge>
          <h1 className="mt-2 font-heading text-2xl font-bold text-[#181322]">
            Daily Activity Submission
          </h1>
          <p className="mt-1 text-xs text-[#625B70]">
            Personal Goal: <strong className="text-[#181322]">{goal.title}</strong> · Opens{" "}
            {formatIstDateTime(activeWindow.submissionOpenAt)} · Closes{" "}
            {formatIstDateTime(activeWindow.effectiveCloseAt)}
          </p>
        </div>
        <DeadlineCountdown closeAtIso={activeWindow.effectiveCloseAt} />
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]"
        >
          {submitError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Personal Goal Activity</CardTitle>
            <CardDescription>
              Describe what you accomplished on {activeWindow.activityDate} towards "{goal.title}".
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sub-activity">Personal activity description (Required)</Label>
              <Textarea
                id="sub-activity"
                value={activityDescription}
                onChange={(e) => setActivityDescription(e.target.value)}
                placeholder="Describe what you built, practiced, or studied towards your goal..."
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sub-reflection">Key learning or reflection (Optional)</Label>
              <Textarea
                id="sub-reflection"
                value={learningSummary}
                onChange={(e) => setLearningSummary(e.target.value)}
                placeholder="Any takeaway or blocker you resolved..."
                className="min-h-[72px]"
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-lg">2. µLearn Dashboard Tasks (Mandatory)</CardTitle>
              <CardDescription>
                Record at least one µLearn dashboard task completed separately from your personal
                goal.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setTasks((prev) => [
                  ...prev,
                  { title: "", taskHashtag: "", taskUrl: "", description: "" },
                ])
              }
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add task
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {tasks.map((task, idx) => (
              <div
                key={idx}
                className="space-y-3 rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#6D28D9]">
                    µLearn Task #{idx + 1}
                  </span>
                  {tasks.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setTasks((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                      Remove
                    </Button>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`task-hashtag-${idx}`}>
                    Official µLearn task hashtag (Required)
                  </Label>
                  <TaskHashtagInput
                    id={`task-hashtag-${idx}`}
                    value={task.taskHashtag}
                    onChange={(nextVal) =>
                      setTasks((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, taskHashtag: nextVal } : t))
                      )
                    }
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor={`task-title-${idx}`}>Task title (Required)</Label>
                    <Input
                      id={`task-title-${idx}`}
                      value={task.title}
                      onChange={(e) =>
                        setTasks((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, title: e.target.value } : t))
                        )
                      }
                      placeholder="e.g. Prompt Engineering Basics"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`task-url-${idx}`}>Task URL (Optional)</Label>
                    <Input
                      id={`task-url-${idx}`}
                      type="url"
                      value={task.taskUrl}
                      onChange={(e) =>
                        setTasks((prev) =>
                          prev.map((t, i) => (i === idx ? { ...t, taskUrl: e.target.value } : t))
                        )
                      }
                      placeholder="https://app.mulearn.org/..."
                    />
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">3. LinkedIn Update &amp; Hashtags</CardTitle>
            <CardDescription>
              Provide the link to your published LinkedIn post and confirm the official hashtags
              used.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="sub-linkedin">LinkedIn post URL (Required)</Label>
              <Input
                id="sub-linkedin"
                type="url"
                value={linkedinPostUrl}
                onChange={(e) => setLinkedinPostUrl(e.target.value)}
                placeholder="https://www.linkedin.com/posts/..."
                required
              />
            </div>

            <div className="rounded-lg border border-[#DDD6FE] bg-[#F9F7FD] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#181322]">
                  Official required hashtags: {requiredHashtags.join(" ")}
                </span>
                <Button type="button" variant="outline" size="sm" onClick={handleCopyHashtags}>
                  {copiedTags ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      Copy hashtags
                    </>
                  )}
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sub-hashtags">Declared hashtags included in post (Required)</Label>
              <Input
                id="sub-hashtags"
                value={declaredHashtagsText}
                onChange={(e) => setDeclaredHashtagsText(e.target.value)}
                placeholder={requiredHashtags.join(" ")}
                required
              />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">4. Supporting Evidence (Optional)</CardTitle>
            <CardDescription>
              Upload a screenshot/photo (auto-compressed WebP) or PDF (max 300 KB) directly to
              private Backblaze B2 storage, or provide an external link.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <EvidenceDropzone
              state={fileUpload.state}
              progress={fileUpload.progress}
              loadedBytes={fileUpload.loadedBytes}
              totalBytes={fileUpload.totalBytes}
              error={fileUpload.error}
              selectedFile={fileUpload.selectedFile}
              previewUrl={fileUpload.previewUrl}
              attachment={fileUpload.attachment}
              isBusy={fileUpload.isBusy}
              onSelectFile={(f) => void fileUpload.startUpload(f)}
              onCancel={fileUpload.cancel}
              onRetry={() => void fileUpload.retry()}
              onRemove={() => void fileUpload.remove()}
            />

            <div className="space-y-1.5">
              <Label htmlFor="sub-ev-link">Additional evidence link (Optional)</Label>
              <Input
                id="sub-ev-link"
                type="url"
                value={additionalEvidenceUrl}
                onChange={(e) => setAdditionalEvidenceUrl(e.target.value)}
                placeholder="https://github.com/..."
              />
            </div>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E7E0F0] bg-white p-4">
          <p className="text-xs text-[#625B70]">
            Unsent drafts save locally; consistency counts only after Firestore server commit.
          </p>
          <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={submitting || fileUpload.isBusy}>
            {submitting
              ? "Committing submission..."
              : fileUpload.isBusy
                ? "Uploading attachment..."
                : `Submit Day ${activeWindow.dayNumber}`}
          </Button>
        </div>
      </form>
    </div>
  );
}
