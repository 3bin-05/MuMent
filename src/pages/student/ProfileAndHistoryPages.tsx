import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, ChevronDown, ChevronUp, ExternalLink, FileDown, Pencil } from "lucide-react";
import { doc, getDoc } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { StatePanel } from "@/components/shared/StatePanel";
import { EligibilityBadge, VerificationStatusBadge } from "@/components/shared/StatusBadge";
import {
  ConsistencyCalendar,
  type CalendarSubmissionInfo,
} from "@/components/student/ConsistencyCalendar";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { authorizePrivateEvidenceDownload } from "@/services/cloudinary.service";
import {
  editDailySubmissionInWindow,
  fetchSubmissionDetail,
} from "@/services/submission.service";
import { formatIstDateTime } from "@shared/challenge-time";
import { isWindowOpen } from "@shared/challenge-time";
import { parseHashtagInput } from "@shared/validation/schemas";

export function CalendarPage() {
  const dash = useStudentDashboard();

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

  if (dash.isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          30-Day Consistency Calendar
        </h1>
        <p className="text-sm text-[#625B70]">
          Select any day cell to inspect its IST submission window, activity, and review feedback.
        </p>
      </div>
      <Card>
        <CardContent className="pt-6">
          <ConsistencyCalendar
            days={dash.data.consistency.days}
            submissionsByDay={submissionsByDay}
          />
        </CardContent>
      </Card>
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
            <Card key={s.id} className="transition-colors hover:border-[#D3C6E6]">
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="purple">Day {s.dayNumber}</Badge>
                    <VerificationStatusBadge status={s.status} />
                    <span className="text-xs text-[#898394]">
                      {formatIstDateTime(s.submittedAt)}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-sm text-[#181322]">{s.activityDescription}</p>
                  <p className="text-xs text-[#625B70]">
                    µLearn Tasks: {s.muLearnTasks.map((t) => t.title).join(", ")}
                  </p>
                </div>
                <Button asChild variant="outline" size="sm" className="shrink-0">
                  <Link to={`/student/submissions/${s.id}`}>Inspect</Link>
                </Button>
              </CardContent>
            </Card>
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
    queryKey: ["student", "submission", id],
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !id) throw new Error("Missing submission identifier.");
      const detail = await fetchSubmissionDetail(db, id);
      if (!detail) throw new Error("Submission not found.");
      const evDocs = await Promise.all(
        detail.evidenceIds.map((eid) => getDoc(doc(db, "evidence", eid)))
      );
      const evidence = evDocs
        .filter((e) => e.exists())
        .map((e) => {
          const raw = e.data() as Record<string, unknown>;
          return {
            id: e.id,
            originalFilename: String(raw["originalFilename"] ?? "evidence"),
            bytes: Number(raw["bytes"] ?? 0),
          };
        });
      return { detail, evidence };
    },
    enabled: Boolean(id),
  });

  const [editing, setEditing] = useState(false);
  const [activityDescription, setActivityDescription] = useState("");
  const [learningSummary, setLearningSummary] = useState("");
  const [linkedinPostUrl, setLinkedinPostUrl] = useState("");
  const [hashtagsText, setHashtagsText] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (sub?.detail) {
      setActivityDescription(sub.detail.activityDescription);
      setLearningSummary(sub.detail.learningSummary ?? "");
      setLinkedinPostUrl(sub.detail.linkedinPostUrl);
      setHashtagsText(sub.detail.declaredHashtags.join(" "));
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

  const handleOpenEvidence = async (evidenceId: string) => {
    try {
      const res = await authorizePrivateEvidenceDownload({
        getIdToken: getAccessToken,
        evidenceId,
      });
      window.open(res.downloadUrl, "_blank", "noopener,noreferrer");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not authorize evidence access.");
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user || !dash.data) return;
    setSaving(true);
    try {
      await editDailySubmissionInWindow({
        db,
        uid: user.id,
        submissionId: detail.id,
        challenge: dash.data.challenge,
        schedule: dash.data.schedule,
        input: {
          activityDescription: activityDescription.trim(),
          learningSummary: learningSummary.trim(),
          linkedinPostUrl: linkedinPostUrl.trim(),
          declaredHashtags: parseHashtagInput(hashtagsText),
          tasks: detail.muLearnTasks.map((t) => ({
            title: t.title,
            taskUrl: t.taskUrl ?? "",
            description: t.description ?? "",
          })),
          additionalEvidenceUrl: detail.additionalEvidenceUrl ?? "",
        },
      });
      toast.success("Submission updated within open window.");
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["student"] });
      await refetch();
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
                <Label htmlFor="edit-tags">Declared hashtags</Label>
                <Input
                  id="edit-tags"
                  value={hashtagsText}
                  onChange={(e) => setHashtagsText(e.target.value)}
                  required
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
                    Attached Private Evidence (Cloudinary)
                  </p>
                  <div className="mt-1.5 space-y-1.5">
                    {evidence.map((ev) => (
                      <Button
                        key={ev.id}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleOpenEvidence(ev.id)}
                      >
                        <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
                        Open {ev.originalFilename} ({Math.round(ev.bytes / 1024)} KB)
                      </Button>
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

  if (dash.isLoading) return <Skeleton className="h-96 w-full rounded-xl" />;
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

  const { goal, consistency, submissions } = dash.data;

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex flex-col justify-between gap-6 p-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Avatar className="h-20 w-20">
              {user?.avatarUrl ? (
                <AvatarImage src={user.avatarUrl} alt={user.fullName ?? "Student"} />
              ) : null}
              <AvatarFallback className="text-xl">{getInitials(user?.fullName)}</AvatarFallback>
            </Avatar>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading text-2xl font-bold text-[#181322]">
                  {user?.fullName || "Participant"}
                </h1>
                <EligibilityBadge status={consistency.eligibilityStatus} />
              </div>
              <p className="text-sm text-[#625B70]">
                {studentProfile?.department} · Division {studentProfile?.division}
              </p>
              <div className="flex flex-wrap gap-4 pt-1 text-xs text-[#625B70]">
                <span>
                  <strong className="text-[#181322]">µ-ID:</strong> {studentProfile?.muId}
                </span>
                {studentProfile?.contactNumber && (
                  <span>
                    <strong className="text-[#181322]">Contact:</strong>{" "}
                    {studentProfile.contactNumber}
                  </span>
                )}
                {studentProfile?.linkedinUrl && (
                  <a
                    href={studentProfile.linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline"
                  >
                    LinkedIn Profile <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <Button asChild variant="outline" size="sm">
            <Link to="/student/profile/edit">
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              Edit permitted details
            </Link>
          </Button>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Current Streak", val: `${consistency.currentStreak}d` },
          { label: "Longest Streak", val: `${consistency.longestStreak}d` },
          { label: "Submitted", val: `${consistency.submittedDays}/${consistency.totalDays || 30}` },
          { label: "Verified", val: `${consistency.verifiedDays}/${consistency.totalDays || 30}` },
          { label: "Missed Days", val: `${consistency.missedDays}` },
          { label: "µLearn Tasks", val: `${consistency.totalMulearnTasks}` },
        ].map((m) => (
          <Card key={m.label}>
            <CardContent className="p-4">
              <p className="text-xs text-[#625B70]">{m.label}</p>
              <p className="mt-1 font-heading text-xl font-bold tabular-nums text-[#181322]">
                {m.val}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardDescription>Approved Personal Goal</CardDescription>
              <CardTitle className="mt-1">{goal?.title ?? "No goal submitted"}</CardTitle>
            </div>
            {goal && <VerificationStatusBadge status={goal.verificationStatus} />}
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#625B70]">
          {goal && <p>{goal.description}</p>}
          <div className="space-y-1.5 pt-2">
            <div className="flex justify-between text-xs">
              <span>Verified completion progress</span>
              <span className="font-semibold tabular-nums">
                {consistency.verifiedCompletionPercent}%
              </span>
            </div>
            <Progress value={consistency.verifiedCompletionPercent} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">30-Day Consistency Map</CardTitle>
        </CardHeader>
        <CardContent>
          <ConsistencyCalendar days={consistency.days} submissionsByDay={submissionsByDay} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Complete Activity Timeline</CardTitle>
          <CardDescription>
            Historical activities are preserved permanently, even if your consistency streak breaks.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {submissions.length === 0 ? (
            <p className="text-sm text-[#898394]">No daily activities logged yet.</p>
          ) : (
            submissions.map((s) => {
              const open = expandedId === s.id;
              return (
                <div key={s.id} className="rounded-xl border border-[#E7E0F0] bg-white">
                  <button
                    type="button"
                    onClick={() => setExpandedId(open ? null : s.id)}
                    className="flex w-full items-center justify-between gap-3 p-4 text-left cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Badge variant="purple">Day {s.dayNumber}</Badge>
                      <VerificationStatusBadge status={s.status} />
                      <span className="text-sm font-medium text-[#181322]">
                        {s.muLearnTasks[0]?.title ?? "µLearn Task"}
                      </span>
                    </div>
                    {open ? (
                      <ChevronUp className="h-4 w-4 text-[#625B70]" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#625B70]" aria-hidden="true" />
                    )}
                  </button>
                  {open && (
                    <div className="space-y-3 border-t border-[#E7E0F0] bg-[#F9F7FD] p-4 text-sm text-[#625B70]">
                      <p className="whitespace-pre-wrap text-[#181322]">{s.activityDescription}</p>
                      <div>
                        <p className="text-xs font-semibold text-[#181322]">µLearn Tasks</p>
                        <ul className="mt-1 list-disc pl-5 text-xs">
                          {s.muLearnTasks.map((t) => (
                            <li key={t.id}>{t.title}</li>
                          ))}
                        </ul>
                      </div>
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <a
                          href={s.linkedinPostUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#6D28D9] hover:underline"
                        >
                          LinkedIn Post <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        </a>
                        <span>Hashtags: {s.declaredHashtags.join(" ")}</span>
                      </div>
                      {s.reviewerRemarks && (
                        <p className="rounded-md border border-[#E7E0F0] bg-white p-2.5 text-xs">
                          <strong className="text-[#181322]">Reviewer feedback:</strong>{" "}
                          {s.reviewerRemarks}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>
    </div>
  );
}
