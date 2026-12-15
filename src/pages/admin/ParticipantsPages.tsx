import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ExternalLink, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { EligibilityBadge, VerificationStatusBadge } from "@/components/shared/StatusBadge";
import { ConsistencyCalendar } from "@/components/student/ConsistencyCalendar";
import { apiFetch } from "@/lib/api";
import { useAppAuth } from "@/providers/AuthProvider";
import {
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
} from "@shared/constants/programme";
import { formatIstDateTime } from "@shared/challenge-time";
import type { ConsistencySummary } from "@shared/eligibility";
import type { EligibilityStatus, GoalVerificationStatus } from "@shared/types/domain";

interface ParticipantRow {
  userId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  department: string | null;
  division: string | null;
  muId: string | null;
  linkedinUrl: string | null;
  goalStatus: GoalVerificationStatus | null;
  currentStreak: number;
  submittedDays: number;
  verifiedDays: number;
  missedDays: number;
  eligibilityStatus: EligibilityStatus;
  lastSubmittedAt: string | null;
}

export function AdminParticipantsPage() {
  const { challenge, getAccessToken } = useAppAuth();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [department, setDepartment] = useState("all");
  const [division, setDivision] = useState("all");
  const [goalStatus, setGoalStatus] = useState("all");
  const [eligibility, setEligibility] = useState("all");
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = new URLSearchParams({
    page: String(page),
    pageSize: "25",
  });
  if (debouncedQuery) queryParams.set("q", debouncedQuery);
  if (department !== "all") queryParams.set("department", department);
  if (division !== "all") queryParams.set("division", division);
  if (goalStatus !== "all") queryParams.set("goalStatus", goalStatus);
  if (eligibility !== "all") queryParams.set("eligibility", eligibility);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "participants", queryParams.toString()],
    queryFn: () =>
      apiFetch<{
        items: ParticipantRow[];
        pagination: { page: number; totalPages: number; total: number };
      }>(`/api/admin/participants?${queryParams.toString()}`, { getToken: getAccessToken }),
  });

  const departments = challenge?.config.eligibleDepartments ?? [...DEFAULT_ELIGIBLE_DEPARTMENTS];
  const divisions = challenge?.config.eligibleDivisions ?? [...DEFAULT_ELIGIBLE_DIVISIONS];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Participants Directory</h1>
        <p className="text-sm text-[#625B70]">
          Search and filter enrolled students. Click any participant to inspect their 30-day
          journey.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-[#898394]"
              aria-hidden="true"
            />
            <Input
              aria-label="Search participants"
              placeholder="Search name, email, or µ-ID..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
            />
          </div>

          <Select
            value={department}
            onValueChange={(v) => {
              setDepartment(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="All departments" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All departments</SelectItem>
              {departments.map((d) => (
                <SelectItem key={d} value={d}>
                  {d}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={division}
            onValueChange={(v) => {
              setDivision(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="All divisions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All divisions</SelectItem>
              {divisions.map((div) => (
                <SelectItem key={div} value={div}>
                  Division {div}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={goalStatus}
            onValueChange={(v) => {
              setGoalStatus(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Goal status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All goal states</SelectItem>
              <SelectItem value="approved">Goal approved</SelectItem>
              <SelectItem value="pending_review">Goal pending</SelectItem>
              <SelectItem value="rejected">Goal rejected</SelectItem>
              <SelectItem value="none">No goal</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={eligibility}
            onValueChange={(v) => {
              setEligibility(v);
              setPage(1);
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder="Eligibility" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All eligibility states</SelectItem>
              <SelectItem value="maintaining_consistency">Maintaining consistency</SelectItem>
              <SelectItem value="eligible">Eligible</SelectItem>
              <SelectItem value="pending_final_verification">Awaiting verification</SelectItem>
              <SelectItem value="disqualified">Disqualified</SelectItem>
              <SelectItem value="goal_awaiting_approval">Goal awaiting approval</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-80 rounded-xl" />
      ) : isError || !data ? (
        <StatePanel
          variant="error"
          title="Unable to load participants"
          description="Retry fetching directory."
          onRetry={() => void refetch()}
        />
      ) : data.items.length === 0 ? (
        <StatePanel
          variant="empty"
          title="No matching participants"
          description="Adjust your search query or filters."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E7E0F0] bg-[#F9F7FD] text-xs font-semibold text-[#625B70]">
                <tr>
                  <th className="px-4 py-3">Participant</th>
                  <th className="px-4 py-3">Dept / Div</th>
                  <th className="px-4 py-3">µ-ID</th>
                  <th className="px-4 py-3">Goal</th>
                  <th className="px-4 py-3">Sub / Ver / Miss</th>
                  <th className="px-4 py-3">Eligibility</th>
                  <th className="px-4 py-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0F0]">
                {data.items.map((p) => (
                  <tr key={p.userId} className="hover:bg-[#F9F7FD]/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar className="h-8 w-8">
                          {p.avatarUrl ? <AvatarImage src={p.avatarUrl} alt="" /> : null}
                          <AvatarFallback className="text-xs">
                            {getInitials(p.fullName)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium text-[#181322]">{p.fullName || "Unnamed"}</p>
                          <p className="text-xs text-[#898394]">{p.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-[#625B70]">
                      {p.department ?? "—"} · {p.division ?? "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#181322]">{p.muId ?? "—"}</td>
                    <td className="px-4 py-3">
                      {p.goalStatus ? (
                        <VerificationStatusBadge status={p.goalStatus} />
                      ) : (
                        <span className="text-xs text-[#898394]">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs tabular-nums">
                      {p.submittedDays} / {p.verifiedDays} / {p.missedDays}
                    </td>
                    <td className="px-4 py-3">
                      <EligibilityBadge status={p.eligibilityStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button asChild variant="outline" size="sm">
                        <Link to={`/admin/participants/${p.userId}`}>View</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-[#E7E0F0] px-4 py-3 text-xs text-[#625B70]">
            <span>
              Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.total}{" "}
              participants)
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

interface ParticipantDetailPayload {
  participant: {
    id: string;
    fullName: string | null;
    email: string;
    workosUserId: string;
    avatarUrl: string | null;
    accountStatus: string;
  };
  profile: {
    department: string;
    division: string;
    muId: string;
    linkedinUrl: string;
  } | null;
  goal: {
    id: string;
    title: string;
    category: string;
    description: string;
    expectedOutcome: string;
    verificationStatus: GoalVerificationStatus;
  } | null;
  consistency: ConsistencySummary;
  submissions: Array<{
    id: string;
    dayNumber: number;
    activityDescription: string;
    linkedinPostUrl: string;
    declaredHashtags: string[];
    verificationStatus: "pending_review" | "verified" | "rejected";
    reviewerRemarks: string | null;
    submittedAt: string;
    tasks: Array<{ id: string; title: string; taskUrl: string | null }>;
  }>;
}

export function AdminParticipantDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { getAccessToken } = useAppAuth();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin", "participant", id],
    queryFn: () =>
      apiFetch<ParticipantDetailPayload>(`/api/admin/participants/${id}`, {
        getToken: getAccessToken,
      }),
    enabled: Boolean(id),
  });

  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Participant record unavailable"
        description="Retry loading student details."
        onRetry={() => void refetch()}
      />
    );
  }

  const { participant, profile, goal, consistency, submissions } = data;
  const subMap = new Map(submissions.map((s) => [s.dayNumber, s]));

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Button asChild variant="outline" size="sm">
          <Link to="/admin/participants">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Directory
          </Link>
        </Button>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          {participant.fullName || participant.email}
        </h1>
      </div>

      <Card>
        <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16">
              {participant.avatarUrl ? <AvatarImage src={participant.avatarUrl} alt="" /> : null}
              <AvatarFallback>{getInitials(participant.fullName)}</AvatarFallback>
            </Avatar>
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-[#181322]">{participant.email}</p>
              <p className="text-xs text-[#625B70]">
                {profile?.department} · Division {profile?.division} · µ-ID:{" "}
                <strong className="text-[#181322]">{profile?.muId}</strong>
              </p>
              <p className="text-xs text-[#898394]">WorkOS ID: {participant.workosUserId}</p>
              {profile?.linkedinUrl && (
                <a
                  href={profile.linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#6D28D9] hover:underline"
                >
                  LinkedIn Profile <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
          <EligibilityBadge status={consistency.eligibilityStatus} />
        </CardContent>
      </Card>

      {goal && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardDescription>Personal Goal ({goal.category})</CardDescription>
              <CardTitle>{goal.title}</CardTitle>
            </div>
            <VerificationStatusBadge status={goal.verificationStatus} />
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-[#625B70]">
            <p>{goal.description}</p>
            <p className="text-xs">
              <strong className="text-[#181322]">Expected outcome:</strong> {goal.expectedOutcome}
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">30-Day Consistency Map</CardTitle>
        </CardHeader>
        <CardContent>
          <ConsistencyCalendar days={consistency.days} submissionsByDay={subMap} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submitted Activities ({submissions.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {submissions.map((s) => (
            <div
              key={s.id}
              className="flex flex-col justify-between gap-3 rounded-lg border border-[#E7E0F0] p-4 sm:flex-row sm:items-center"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-bold text-[#6D28D9]">Day {s.dayNumber}</span>
                  <VerificationStatusBadge status={s.verificationStatus} />
                  <span className="text-xs text-[#898394]">{formatIstDateTime(s.submittedAt)}</span>
                </div>
                <p className="text-sm text-[#181322]">{s.activityDescription}</p>
                <p className="text-xs text-[#625B70]">
                  Tasks: {s.tasks.map((t) => t.title).join(", ")}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to={`/admin/submissions/${s.id}`}>Review</Link>
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
