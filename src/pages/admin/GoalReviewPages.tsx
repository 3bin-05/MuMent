import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, CheckCircle2, ExternalLink, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { VerificationStatusBadge } from "@/components/shared/StatusBadge";
import { apiFetch, ApiClientError } from "@/lib/api";
import { useAppAuth } from "@/providers/AuthProvider";

interface GoalQueueItem {
  goal: {
    id: string;
    title: string;
    category: string;
    description: string;
    verificationStatus: "pending_review" | "approved" | "rejected";
    updatedAt: string;
  };
  student: {
    id: string;
    fullName: string | null;
    email: string;
    department: string | null;
    division: string | null;
    muId: string | null;
  };
}

export function AdminGoalsQueuePage() {
  const { getAccessToken } = useAppAuth();
  const [statusFilter, setStatusFilter] = useState("pending_review");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "goals", statusFilter],
    queryFn: () =>
      apiFetch<{ items: GoalQueueItem[] }>(`/api/admin/goals?status=${statusFilter}`, {
        getToken: getAccessToken,
      }),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#181322]">
            Personal Goal Verification Queue
          </h1>
          <p className="text-sm text-[#625B70]">
            Students cannot begin daily submissions until their personal goal is approved.
          </p>
        </div>

        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="pending_review">Pending review</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            <SelectItem value="rejected">Rejected</SelectItem>
            <SelectItem value="all">All goals</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {isLoading ? (
        <Skeleton className="h-72 rounded-xl" />
      ) : isError || !data ? (
        <StatePanel
          variant="error"
          title="Unable to load goals queue"
          description="Retry fetching queue."
          onRetry={() => void refetch()}
        />
      ) : data.items.length === 0 ? (
        <StatePanel
          variant="empty"
          title="Goal review queue is clear"
          description="No personal goals match the selected filter."
        />
      ) : (
        <div className="space-y-3">
          {data.items.map(({ goal, student }) => (
            <Card key={goal.id}>
              <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <VerificationStatusBadge status={goal.verificationStatus} />
                    <span className="text-xs font-medium text-[#6D28D9]">{goal.category}</span>
                    <span className="text-xs text-[#898394]">
                      {student.fullName} ({student.muId}) · {student.department}
                    </span>
                  </div>
                  <p className="font-heading text-base font-semibold text-[#181322]">
                    {goal.title}
                  </p>
                  <p className="line-clamp-2 text-sm text-[#625B70]">{goal.description}</p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link to={`/admin/goals/${goal.id}`}>Review Goal</Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

interface GoalDetailPayload {
  goal: {
    id: string;
    title: string;
    category: string;
    description: string;
    expectedOutcome: string;
    verificationStatus: "pending_review" | "approved" | "rejected";
    reviewerRemarks: string | null;
    version: number;
  };
  student: {
    id: string;
    fullName: string | null;
    email: string;
    department: string | null;
    division: string | null;
    muId: string | null;
    linkedinUrl: string | null;
  };
  revisions: Array<{ id: string; version: number; title: string; description: string; createdAt: string }>;
}

export function AdminGoalDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { getAccessToken } = useAppAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "goal", id],
    queryFn: () =>
      apiFetch<GoalDetailPayload>(`/api/admin/goals/${id}`, { getToken: getAccessToken }),
    enabled: Boolean(id),
  });

  const [remarks, setRemarks] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (isLoading) return <Skeleton className="h-80 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load personal goal"
        description="Please retry."
        onRetry={() => void refetch()}
      />
    );
  }

  const { goal, student, revisions } = data;

  const submitDecision = async (decision: "approved" | "rejected") => {
    if (decision === "rejected" && remarks.trim().length < 5) {
      toast.error("Provide meaningful rejection remarks (at least 5 characters).");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/goals/${goal.id}`, {
        method: "PATCH",
        getToken: getAccessToken,
        body: JSON.stringify({
          decision,
          remarks: remarks.trim(),
          version: goal.version,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["admin"] });
      toast.success(decision === "approved" ? "Personal goal approved." : "Personal goal rejected.");
      navigate("/admin/goals");
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        toast.error("Goal changed concurrently. Refreshing latest state.");
        await refetch();
      } else {
        toast.error(err instanceof ApiClientError ? err.message : "Failed to save review.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link to="/admin/goals">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Goal Queue
          </Link>
        </Button>
        <VerificationStatusBadge status={goal.verificationStatus} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardDescription>{goal.category}</CardDescription>
            <CardTitle className="text-xl">{goal.title}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <h3 className="font-semibold text-[#181322]">30-Day Commitment Description</h3>
              <p className="mt-1 whitespace-pre-wrap text-[#625B70]">{goal.description}</p>
            </div>
            <div>
              <h3 className="font-semibold text-[#181322]">Expected Outcome</h3>
              <p className="mt-1 whitespace-pre-wrap text-[#625B70]">{goal.expectedOutcome}</p>
            </div>

            <div className="space-y-2 border-t border-[#E7E0F0] pt-4">
              <Label htmlFor="goal-review-remarks">
                Reviewer Remarks (Required for rejection, optional for approval)
              </Label>
              <Textarea
                id="goal-review-remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Explain approval notes or specific improvements required..."
              />
              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  disabled={submitting}
                  onClick={() => void submitDecision("approved")}
                  className="bg-[#15803D] hover:bg-[#166534]"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Approve Goal
                </Button>
                <Button
                  variant="destructive"
                  disabled={submitting}
                  onClick={() => void submitDecision("rejected")}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Reject with Remarks
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Participant Identity</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs text-[#625B70]">
              <p className="text-sm font-semibold text-[#181322]">{student.fullName}</p>
              <p>{student.email}</p>
              <p>
                {student.department} · Div {student.division}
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
                  LinkedIn Profile <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </CardContent>
          </Card>

          {revisions.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Previous Revisions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs text-[#625B70]">
                {revisions.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#E7E0F0] p-2.5">
                    <p className="font-semibold text-[#181322]">v{r.version}: {r.title}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
