import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  FileDown,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { VerificationStatusBadge } from "@/components/shared/StatusBadge";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useChallengeSchedule } from "@/hooks/useChallengeSchedule";
import { useAppAuth } from "@/providers/AuthProvider";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import {
  fetchAdminSubmissionDetail,
  fetchAdminSubmissionsQueue,
  reviewAdminSubmission,
} from "@/services/admin.service";
import { authorizePrivateEvidenceDownload } from "@/services/cloudinary.service";
import { REJECTION_REASON_TEMPLATES } from "@shared/constants/programme";
import { formatIstDateTime } from "@shared/challenge-time";
import type { ReviewChecklist } from "@shared/types/domain";

export function AdminSubmissionsQueuePage() {
  const [statusFilter, setStatusFilter] = useState("pending_review");
  const [dayFilter, setDayFilter] = useState("all");
  const [search, setSearch] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.admin.submissionsQueue(statusFilter, dayFilter),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore not initialized.");
      return fetchAdminSubmissionsQueue(db, {
        status: statusFilter,
        dayNumber: dayFilter !== "all" ? Number(dayFilter) : undefined,
      });
    },
    staleTime: QUERY_STALE_TIMES.ADMIN_QUEUE,
  });

  // Filter client-side over the loaded queue to avoid 100s of Firestore reads per keystroke
  const filteredRows = useMemo(() => {
    const rows = data ?? [];
    const needle = search.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(({ student }) => {
      const hay = `${student.fullName ?? ""} ${student.email} ${student.muId ?? ""}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [data, search]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          Daily Submission Review Queue
        </h1>
        <p className="text-sm text-[#625B70]">
          Every daily update requires individual inspection of activity, µLearn task, LinkedIn
          post, and hashtags.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
          <Input
            placeholder="Filter by student name, email, or µ-ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending_review">Pending review</SelectItem>
              <SelectItem value="verified">Verified</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="all">All</SelectItem>
            </SelectContent>
          </Select>
          <Select value={dayFilter} onValueChange={setDayFilter}>
            <SelectTrigger>
              <SelectValue placeholder="All days" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All challenge days</SelectItem>
              {Array.from({ length: 30 }, (_, i) => i + 1).map((d) => (
                <SelectItem key={d} value={String(d)}>
                  Day {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : isError || !data ? (
        <StatePanel
          variant="error"
          title="Unable to load review queue"
          description="Retry fetching submissions."
          onRetry={() => void refetch()}
        />
      ) : filteredRows.length === 0 ? (
        <StatePanel
          variant="empty"
          title="Review queue is empty"
          description="No submissions match the selected filters."
        />
      ) : (
        <div className="space-y-3">
          {filteredRows.map(({ submission, student, flags }) => (
            <Card key={submission.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="purple">Day {submission.dayNumber}</Badge>
                    <VerificationStatusBadge status={submission.status} />
                    {flags.duplicateLinkedinUrl && (
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Duplicate LinkedIn URL
                      </Badge>
                    )}
                    <span className="text-xs text-[#898394]">
                      {student.fullName} · {student.muId} ·{" "}
                      {formatIstDateTime(submission.submittedAt)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm text-[#181322]">
                    {submission.activityDescription}
                  </p>
                  <p className="text-xs text-[#625B70]">
                    µLearn: {submission.muLearnTasks.map((t) => t.title).join(", ")}
                  </p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link to={`/admin/submissions/${submission.id}`}>Inspect &amp; Review</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

const DEFAULT_CHECKLIST: ReviewChecklist = {
  relatesToGoal: true,
  linkedinMatchesActivity: true,
  linkedinBelongsToParticipant: true,
  requiredHashtagsPresent: true,
  mulearnTaskReported: true,
  mulearnTaskVerified: false,
  evidenceRelevant: true,
  appearsGenuine: true,
};

export function AdminSubmissionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, getAccessToken } = useAppAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const remarksRef = useRef<HTMLTextAreaElement | null>(null);

  const challengeQuery = useChallengeSchedule(PRIMARY_CHALLENGE_ID);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.admin.submissionDetail(id ?? ""),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !id) throw new Error("Missing submission ID.");
      return fetchAdminSubmissionDetail(db, id, challengeQuery.data);
    },
    enabled: Boolean(id && challengeQuery.data),
    staleTime: QUERY_STALE_TIMES.ADMIN_QUEUE,
  });

  const [checklist, setChecklist] = useState<ReviewChecklist>(DEFAULT_CHECKLIST);
  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);

  useEffect(() => {
    if (data?.submission) {
      setChecklist(data.submission.reviewChecklist ?? DEFAULT_CHECKLIST);
      setRemarks(data.submission.reviewerRemarks ?? "");
    }
  }, [data?.submission]);

  const handleOpenEvidence = async (evidenceId: string) => {
    try {
      const res = await authorizePrivateEvidenceDownload({
        getIdToken: getAccessToken,
        evidenceId,
      });
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Evidence access authorization failed.");
    }
  };

  const submitDecision = async (decision: "verified" | "rejected") => {
    const db = getFirestoreDb();
    if (!data || !db || !user) return;
    if (decision === "rejected" && remarks.trim().length < 5) {
      toast.error("Rejection requires meaningful remarks (min 5 characters).");
      remarksRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      await reviewAdminSubmission({
        db,
        adminUid: user.id,
        adminEmail: user.email,
        submissionId: data.submission.id,
        input: {
          decision,
          remarks: remarks.trim(),
          rejectionReason: decision === "rejected" ? remarks.trim() : "",
          checklist,
          version: data.submission.version,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["admin", "submissions"] }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.submissionDetail(data.submission.id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.aggregates(PRIMARY_CHALLENGE_ID),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.participantDetail(data.submission.uid),
        }),
      ]);
      toast.success(
        decision === "verified" ? "Submission verified." : "Submission rejected with feedback."
      );
      if (autoAdvance && data.nextPendingSubmissionId) {
        navigate(`/admin/submissions/${data.nextPendingSubmissionId}`);
      } else {
        navigate("/admin/submissions");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to save review.";
      if (msg.includes("CONCURRENT_REVIEW")) {
        toast.error("Submission was modified concurrently. Refreshing latest record.");
        await refetch();
      } else {
        toast.error(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Submission unavailable"
        description="Retry loading submission details."
        onRetry={() => void refetch()}
      />
    );
  }

  const {
    challenge,
    submission,
    student,
    goal,
    evidence,
    suspiciousIndicators,
    nextPendingSubmissionId,
  } = data;

  const hasFlags = Object.values(suspiciousIndicators).some(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button asChild variant="outline" size="sm">
            <Link to="/admin/submissions">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Review Queue
            </Link>
          </Button>
          <div>
            <h1 className="font-heading text-xl font-bold text-[#181322]">
              Day {submission.dayNumber} Authenticity Review
            </h1>
            <p className="text-xs text-[#625B70]">
              Version {submission.version} · Submitted {formatIstDateTime(submission.submittedAt)}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <VerificationStatusBadge status={submission.status} />
          {nextPendingSubmissionId && (
            <Button asChild variant="outline" size="sm">
              <Link to={`/admin/submissions/${nextPendingSubmissionId}`}>
                Next pending
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </Button>
          )}
        </div>
      </div>

      {hasFlags && (
        <div
          role="status"
          className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-4 text-sm text-[#B45309]"
        >
          <p className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            Review indicators flagged for human inspection (not automatic proof of misconduct)
          </p>
          <ul className="mt-1.5 list-disc pl-6 text-xs">
            {suspiciousIndicators.reusedLinkedinUrlSameParticipant && (
              <li>This LinkedIn post URL was submitted on another day by this student.</li>
            )}
            {suspiciousIndicators.sharedLinkedinUrlAcrossParticipants && (
              <li>This LinkedIn post URL also appears in another participant’s submission.</li>
            )}
            {suspiciousIndicators.missingRequiredHashtags && (
              <li>One or more required official hashtags are missing from declared hashtags.</li>
            )}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Student Identity Panel</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-[#625B70]">
            <p className="font-semibold text-[#181322]">{student.fullName}</p>
            <p>{student.email}</p>
            <p>
              {student.department} · Division {student.division}
            </p>
            <p>
              <strong className="text-[#181322]">µ-ID:</strong> {student.muId}
            </p>
            {student.linkedinUrl && (
              <a
                href={student.linkedinUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline"
              >
                Participant LinkedIn Profile{" "}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">LinkedIn Verification Panel</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-xs font-semibold text-[#181322]">Submitted Post URL</p>
              <a
                href={submission.linkedinPostUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[#6D28D9] hover:underline break-all"
              >
                {submission.linkedinPostUrl}
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
            <div>
              <p className="text-xs font-semibold text-[#181322]">Declared Hashtags</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {submission.declaredHashtags.map((t) => (
                  <Badge key={t} variant="purple">
                    {t}
                  </Badge>
                ))}
              </div>
              <p className="mt-1 text-xs text-[#898394]">
                Required: {challenge.requiredHashtags.join(" ")}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Personal Goal &amp; Activity</CardTitle>
            {goal && <CardDescription>Goal: {goal.title}</CardDescription>}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p className="whitespace-pre-wrap text-[#181322]">{submission.activityDescription}</p>
            {submission.learningSummary && (
              <p className="text-xs text-[#625B70]">
                <strong className="text-[#181322]">Reflection:</strong> {submission.learningSummary}
              </p>
            )}
            {evidence.length > 0 && (
              <div className="space-y-2 border-t border-[#E7E0F0] pt-3">
                <p className="text-xs font-semibold text-[#181322]">
                  Supporting Evidence (Private Cloudinary)
                </p>
                {evidence.map((ev) => (
                  <Button
                    key={ev.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => void handleOpenEvidence(ev.id)}
                  >
                    <FileDown className="h-4 w-4" aria-hidden="true" />
                    Inspect {ev.originalFilename} ({Math.round(ev.bytes / 1024)} KB)
                  </Button>
                ))}
              </div>
            )}
            {submission.additionalEvidenceUrl && (
              <a
                href={submission.additionalEvidenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-[#6D28D9] hover:underline"
              >
                Additional Evidence Link <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">µLearn Task Verification Panel</CardTitle>
            <CardDescription>Participant µ-ID: {student.muId}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {submission.muLearnTasks.map((t) => (
              <div key={t.id} className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3">
                <p className="font-semibold text-[#181322]">{t.title}</p>
                {t.description && <p className="mt-1 text-xs text-[#625B70]">{t.description}</p>}
                {t.taskUrl && (
                  <a
                    href={t.taskUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs text-[#6D28D9] hover:underline"
                  >
                    Open Task Link <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card className="border-[#DDD6FE]">
        <CardHeader>
          <CardTitle className="text-base">Reviewer Assessment &amp; Decision</CardTitle>
          <CardDescription>
            Records your manual verification assessment and decision atomically with optimistic
            locking.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            {(
              [
                ["relatesToGoal", "Activity relates to approved personal goal"],
                ["linkedinMatchesActivity", "LinkedIn post corresponds to reported activity"],
                ["linkedinBelongsToParticipant", "LinkedIn post belongs to participant"],
                ["requiredHashtagsPresent", "Required programme hashtags are present"],
                ["mulearnTaskReported", "At least one µLearn task reported"],
                ["mulearnTaskVerified", "µLearn task checked against authorized reference"],
                ["evidenceRelevant", "Supporting evidence (if provided) is relevant"],
                ["appearsGenuine", "Submission appears authentic overall"],
              ] as Array<[keyof ReviewChecklist, string]>
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#E7E0F0] p-2.5 text-xs text-[#181322]"
              >
                <Checkbox
                  checked={checklist[key]}
                  onCheckedChange={(v) => setChecklist((prev) => ({ ...prev, [key]: v === true }))}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-2">
            <Label>Standard rejection reason templates</Label>
            <div className="flex flex-wrap gap-2">
              {REJECTION_REASON_TEMPLATES.map((tpl) => (
                <button
                  key={tpl}
                  type="button"
                  onClick={() => setRemarks(tpl)}
                  className="rounded-md border border-[#E7E0F0] bg-[#F9F7FD] px-2.5 py-1 text-left text-xs text-[#625B70] hover:border-[#6D28D9] hover:text-[#181322] cursor-pointer"
                >
                  {tpl}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sub-review-remarks">Reviewer Remarks (Required when rejecting)</Label>
            <Textarea
              ref={remarksRef}
              id="sub-review-remarks"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Add verification notes or explicit rejection feedback..."
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E7E0F0] pt-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#625B70]">
              <Checkbox
                checked={autoAdvance}
                onCheckedChange={(v) => setAutoAdvance(v === true)}
              />
              Auto-advance to next pending submission
            </label>

            <div className="flex flex-wrap gap-3">
              <Button
                disabled={submitting}
                onClick={() => void submitDecision("verified")}
                className="bg-[#15803D] hover:bg-[#166534]"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                Verify Submission
              </Button>
              <Button
                variant="destructive"
                disabled={submitting}
                onClick={() => void submitDecision("rejected")}
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                Reject Submission
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
