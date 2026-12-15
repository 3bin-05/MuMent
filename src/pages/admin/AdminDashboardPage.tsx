import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { apiFetch } from "@/lib/api";
import { useAppAuth } from "@/providers/AuthProvider";

interface OverviewResponse {
  challenge: { name: string; status: string; durationDays: number };
  activeWindow: { dayNumber: number; activityDate: string } | null;
  summary: {
    totalRegisteredUsers: number;
    completedOnboarding: number;
    goalsAwaitingApproval: number;
    approvedGoals: number;
    activeParticipants: number;
    maintainingConsistency: number;
    disqualifiedParticipants: number;
    completedEligible: number;
    awaitingFinalVerification: number;
    openWindowSubmissions: number;
    totalDailySubmissions: number;
    verifiedSubmissions: number;
    pendingReviewSubmissions: number;
    rejectedSubmissions: number;
    totalMulearnTasks: number;
  };
  dailyTrend: Array<{
    dayNumber: number;
    submitted: number;
    verified: number;
    pending: number;
    rejected: number;
  }>;
  departmentBreakdown: Array<{
    department: string;
    participants: number;
    eligibleOrConsistent: number;
  }>;
}

export function AdminDashboardPage() {
  const { getAccessToken } = useAppAuth();

  const { data, isLoading, isError, error, refetch, isFetching } = useQuery({
    queryKey: ["admin", "overview"],
    queryFn: () =>
      apiFetch<OverviewResponse>("/api/admin/overview", { getToken: getAccessToken }),
    // Refresh every 60s ONLY while tab is visible
    refetchInterval: () =>
      typeof document !== "undefined" && document.visibilityState === "visible" ? 60_000 : false,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-20 rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load administrator overview"
        description={error instanceof Error ? error.message : "Error"}
        onRetry={() => void refetch()}
      />
    );
  }

  const s = data.summary;

  const metricCards = [
    { label: "Registered / Onboarded", value: `${s.totalRegisteredUsers} / ${s.completedOnboarding}` },
    { label: "Goals Pending / Approved", value: `${s.goalsAwaitingApproval} / ${s.approvedGoals}`, to: "/admin/goals" },
    { label: "Consistent / Disqualified", value: `${s.maintainingConsistency} / ${s.disqualifiedParticipants}`, to: "/admin/consistency" },
    { label: "Open Window Submissions", value: `${s.openWindowSubmissions}` },
    { label: "Total / Verified Submissions", value: `${s.totalDailySubmissions} / ${s.verifiedSubmissions}` },
    { label: "Pending Review / Rejected", value: `${s.pendingReviewSubmissions} / ${s.rejectedSubmissions}`, to: "/admin/submissions" },
    { label: "µLearn Tasks Reported", value: `${s.totalMulearnTasks}` },
    { label: "Completed Eligible", value: `${s.completedEligible}`, to: "/admin/eligibility" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#181322]">
            µMENT Operations Overview
          </h1>
          <p className="text-sm text-[#625B70]">
            {data.challenge.name} · Status:{" "}
            <strong className="text-[#181322]">{data.challenge.status.replace("_", " ")}</strong>
            {data.activeWindow
              ? ` · Open window: Day ${data.activeWindow.dayNumber} (${data.activeWindow.activityDate})`
              : ""}
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
          <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} aria-hidden="true" />
          Refresh
        </Button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {metricCards.map((m) => (
          <Card key={m.label} className="hover:border-[#D3C6E6]">
            <CardContent className="p-5">
              <p className="text-xs font-medium text-[#625B70]">{m.label}</p>
              <p className="mt-2 font-heading text-2xl font-bold tabular-nums text-[#181322]">
                {m.value}
              </p>
              {m.to && (
                <Link to={m.to} className="mt-2 inline-block text-xs font-medium text-[#6D28D9] hover:underline">
                  Open queue →
                </Link>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Submission &amp; Verification Trend</CardTitle>
            <CardDescription>Authoritative Turso submission counts per challenge day.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {data.dailyTrend.length === 0 ? (
              <p className="text-sm text-[#898394]">Configure challenge start date to track daily trends.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E0F0" />
                  <XAxis dataKey="dayNumber" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="submitted" name="Submitted" fill="#8B5CF6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="verified" name="Verified" fill="#15803D" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Department-Wise Participation</CardTitle>
            <CardDescription>Total onboarded participants vs consistent/eligible.</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
            {data.departmentBreakdown.length === 0 ? (
              <p className="text-sm text-[#898394]">No onboarded participants yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.departmentBreakdown} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E0F0" />
                  <XAxis type="number" tick={{ fontSize: 11 }} allowDecimals={false} />
                  <YAxis type="category" dataKey="department" width={140} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="participants" name="Participants" fill="#6D28D9" radius={[0, 4, 4, 0]} />
                  <Bar
                    dataKey="eligibleOrConsistent"
                    name="Consistent/Eligible"
                    fill="#A78BFA"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
