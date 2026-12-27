import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Plus, ShieldAlert } from "lucide-react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { EligibilityBadge } from "@/components/shared/StatusBadge";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useAdminAggregates } from "@/hooks/useAdminAggregates";
import { useChallengeSchedule } from "@/hooks/useChallengeSchedule";
import { useAppAuth } from "@/providers/AuthProvider";
import {
  fetchAdminAuditLogs,
  fetchAdminIncidents,
  generateExportDataset,
  publishAdminAnnouncement,
  recordAdminIncident,
  updateAdminChallengeSettings,
  type AdminParticipantRow,
} from "@/services/admin.service";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import { escapeCsvCell } from "@shared/validation/sanitize";
import { formatIstDateTime } from "@shared/challenge-time";
import type { ChallengeStatus, EligibilityStatus } from "@shared/types/domain";

function ParticipantMiniTable({ items }: { items: AdminParticipantRow[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-[#898394]">No participants in this category.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border border-[#E7E0F0]">
      <table className="w-full text-left text-xs sm:text-sm">
        <thead className="border-b border-[#E7E0F0] bg-[#F9F7FD] text-[#625B70]">
          <tr>
            <th className="px-3 py-2">Student</th>
            <th className="px-3 py-2">µ-ID</th>
            <th className="px-3 py-2">Sub / Ver / Miss</th>
            <th className="px-3 py-2">Reason / Status</th>
            <th className="px-3 py-2 text-right">Inspect</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#E7E0F0]">
          {items.map((p) => (
            <tr key={p.userId}>
              <td className="px-3 py-2">
                <p className="font-medium text-[#181322]">{p.fullName || p.email}</p>
                <p className="text-xs text-[#898394]">
                  {p.department} · {p.division}
                </p>
              </td>
              <td className="px-3 py-2 font-mono">{p.muId ?? "—"}</td>
              <td className="px-3 py-2 font-mono tabular-nums">
                {p.submittedDays} / {p.verifiedDays} / {p.missedDays}
              </td>
              <td className="px-3 py-2">
                <EligibilityBadge status={p.eligibilityStatus as EligibilityStatus} />
                <p className="mt-1 text-xs text-[#625B70]">{p.eligibilityReason}</p>
              </td>
              <td className="px-3 py-2 text-right">
                <Button asChild variant="outline" size="sm">
                  <Link to={`/admin/participants/${p.userId}`}>View</Link>
                </Button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AdminConsistencyPage() {
  const { data, isLoading, isError, refetch } = useAdminAggregates(PRIMARY_CHALLENGE_ID);

  if (isLoading) return <Skeleton className="h-80 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load consistency monitor"
        description="Retry."
        onRetry={() => void refetch()}
      />
    );
  }

  const { challenge, activeWindow, aggregates } = data;
  const b = {
    maintainingConsistency: aggregates.filter((a) => a.eligibilityStatus === "maintaining_consistency"),
    pendingOpenWindow: activeWindow
      ? aggregates.filter(
          (a) =>
            a.goalStatus === "approved" &&
            !a.submittedTodayOpenWindow &&
            a.eligibilityStatus !== "disqualified"
        )
      : [],
    confirmedMissedDays: aggregates.filter((a) => a.missedDays > 0),
    disqualified: aggregates.filter((a) => a.eligibilityStatus === "disqualified"),
    approachingCompletion: aggregates.filter(
      (a) =>
        a.eligibilityStatus === "maintaining_consistency" &&
        a.submittedDays >= Math.max(1, challenge.durationDays - 5)
    ),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Consistency Monitoring</h1>
        <p className="text-sm text-[#625B70]">
          Open submission windows are never marked as missed before midnight IST closes.
        </p>
      </div>

      <Tabs defaultValue="pendingOpenWindow">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="pendingOpenWindow">
            Pending Open Window ({b.pendingOpenWindow.length})
          </TabsTrigger>
          <TabsTrigger value="maintainingConsistency">
            Consistent ({b.maintainingConsistency.length})
          </TabsTrigger>
          <TabsTrigger value="confirmedMissedDays">
            Missed Days ({b.confirmedMissedDays.length})
          </TabsTrigger>
          <TabsTrigger value="disqualified">Disqualified ({b.disqualified.length})</TabsTrigger>
          <TabsTrigger value="approachingCompletion">
            Approaching Completion ({b.approachingCompletion.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pendingOpenWindow">
          <ParticipantMiniTable items={b.pendingOpenWindow} />
        </TabsContent>
        <TabsContent value="maintainingConsistency">
          <ParticipantMiniTable items={b.maintainingConsistency} />
        </TabsContent>
        <TabsContent value="confirmedMissedDays">
          <ParticipantMiniTable items={b.confirmedMissedDays} />
        </TabsContent>
        <TabsContent value="disqualified">
          <ParticipantMiniTable items={b.disqualified} />
        </TabsContent>
        <TabsContent value="approachingCompletion">
          <ParticipantMiniTable items={b.approachingCompletion} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function AdminEligibilityPage() {
  const { data, isLoading, isError, refetch } = useAdminAggregates(PRIMARY_CHALLENGE_ID);

  if (isLoading) return <Skeleton className="h-80 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load eligibility categories"
        description="Retry."
        onRetry={() => void refetch()}
      />
    );
  }

  const { aggregates } = data;
  const c = {
    eligible: aggregates.filter((a) => a.eligibilityStatus === "eligible"),
    awaitingFinalVerification: aggregates.filter(
      (a) => a.eligibilityStatus === "pending_final_verification"
    ),
    disqualifiedMissedDays: aggregates.filter((a) => a.eligibilityStatus === "disqualified"),
    notEligibleRejected: aggregates.filter((a) => a.eligibilityStatus === "not_eligible_rejected"),
    incompleteParticipation: aggregates.filter(
      (a) =>
        a.eligibilityStatus === "not_started" ||
        a.eligibilityStatus === "goal_awaiting_approval" ||
        a.eligibilityStatus === "maintaining_consistency"
    ),
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          Completion &amp; Disqualification Eligibility
        </h1>
        <p className="text-sm text-[#625B70]">
          Authoritatively computed from verified Firestore records. Pending reviews never cause
          false disqualification.
        </p>
      </div>

      <Tabs defaultValue="eligible">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="eligible">Eligible ({c.eligible.length})</TabsTrigger>
          <TabsTrigger value="awaitingFinalVerification">
            Awaiting Final Verification ({c.awaitingFinalVerification.length})
          </TabsTrigger>
          <TabsTrigger value="disqualifiedMissedDays">
            Disqualified (Missed) ({c.disqualifiedMissedDays.length})
          </TabsTrigger>
          <TabsTrigger value="notEligibleRejected">
            Unresolved Rejection ({c.notEligibleRejected.length})
          </TabsTrigger>
          <TabsTrigger value="incompleteParticipation">
            In Progress / Incomplete ({c.incompleteParticipation.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="eligible">
          <ParticipantMiniTable items={c.eligible} />
        </TabsContent>
        <TabsContent value="awaitingFinalVerification">
          <ParticipantMiniTable items={c.awaitingFinalVerification} />
        </TabsContent>
        <TabsContent value="disqualifiedMissedDays">
          <ParticipantMiniTable items={c.disqualifiedMissedDays} />
        </TabsContent>
        <TabsContent value="notEligibleRejected">
          <ParticipantMiniTable items={c.notEligibleRejected} />
        </TabsContent>
        <TabsContent value="incompleteParticipation">
          <ParticipantMiniTable items={c.incompleteParticipation} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export function AdminReportsPage() {
  const { data, isLoading, isError, refetch } = useAdminAggregates(PRIMARY_CHALLENGE_ID);

  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to generate programme reports"
        description="Retry."
        onRetry={() => void refetch()}
      />
    );
  }

  const { aggregates, summaryTotals } = data;
  const deptMap = new Map<
    string,
    { department: string; registered: number; goalApproved: number; consistent: number; eligible: number; disqualified: number }
  >();
  for (const a of aggregates) {
    const dept = a.department || "Unassigned";
    const row = deptMap.get(dept) ?? {
      department: dept,
      registered: 0,
      goalApproved: 0,
      consistent: 0,
      eligible: 0,
      disqualified: 0,
    };
    row.registered += 1;
    if (a.goalStatus === "approved") row.goalApproved += 1;
    if (a.eligibilityStatus === "maintaining_consistency") row.consistent += 1;
    if (a.eligibilityStatus === "eligible") row.eligible += 1;
    if (a.eligibilityStatus === "disqualified") row.disqualified += 1;
    deptMap.set(dept, row);
  }

  const ibsEligible = aggregates.filter((a) => a.eligibilityStatus === "eligible");
  const goalApproved = aggregates.filter((a) => a.goalStatus === "approved").length;
  const goalPending = aggregates.filter((a) => a.goalStatus === "pending_review").length;
  const goalRejected = aggregates.filter((a) => a.goalStatus === "rejected").length;
  const verifiedSubs = summaryTotals.verifiedSubmissions;
  const pendingSubs = summaryTotals.pendingReviewSubmissions;
  const rejectedSubs = summaryTotals.rejectedSubmissions;
  const totalSubmissions = summaryTotals.totalDailySubmissions;
  const avgStreak =
    aggregates.length > 0
      ? Math.round((aggregates.reduce((acc, a) => acc + a.longestStreak, 0) / aggregates.length) * 10) / 10
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          Programme Analytics &amp; Reports
        </h1>
        <p className="text-sm text-[#625B70]">
          Real-time reports across registration, daily activity, verification, consistency, and IBS
          Software visit eligibility.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Registration &amp; Goals</CardDescription>
            <CardTitle className="text-lg tabular-nums">
              {aggregates.length} onboarded · {goalApproved} approved goals
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#625B70]">
            Pending: {goalPending} · Rejected: {goalRejected}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Verification Breakdown</CardDescription>
            <CardTitle className="text-lg tabular-nums">
              {verifiedSubs} / {totalSubmissions} verified
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#625B70]">
            Pending: {pendingSubs} · Rejected: {rejectedSubs}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription>IBS Software Visit Eligible</CardDescription>
            <CardTitle className="text-lg tabular-nums text-[#15803D]">
              {ibsEligible.length} eligible participants
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#625B70]">
            Avg longest streak: {avgStreak} days
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Department-wise Participation Report</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-[#E7E0F0] bg-[#F9F7FD] text-[#625B70]">
                <tr>
                  <th className="px-3 py-2">Department</th>
                  <th className="px-3 py-2">Registered</th>
                  <th className="px-3 py-2">Goal Approved</th>
                  <th className="px-3 py-2">Consistent</th>
                  <th className="px-3 py-2">Disqualified</th>
                  <th className="px-3 py-2">Eligible</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E0F0]">
                {Array.from(deptMap.values()).map((d) => (
                  <tr key={d.department}>
                    <td className="px-3 py-2 font-medium text-[#181322]">{d.department}</td>
                    <td className="px-3 py-2 tabular-nums">{d.registered}</td>
                    <td className="px-3 py-2 tabular-nums">{d.goalApproved}</td>
                    <td className="px-3 py-2 tabular-nums">{d.consistent}</td>
                    <td className="px-3 py-2 tabular-nums">{d.disqualified}</td>
                    <td className="px-3 py-2 font-semibold tabular-nums text-[#15803D]">
                      {d.eligible}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">IBS Software Visit Eligibility Report</CardTitle>
          <CardDescription>
            Participants who satisfied all 30-day verified completion criteria.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ParticipantMiniTable items={ibsEligible} />
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminExportsPage() {
  const { user } = useAppAuth();
  const [scope, setScope] = useState<"participants" | "submissions">("participants");
  const [exporting, setExporting] = useState(false);

  const handleCsvExport = async () => {
    const db = getFirestoreDb();
    if (!db || !user) return;
    setExporting(true);
    try {
      const rows = await generateExportDataset(db, user.id, user.email, scope);
      if (rows.length === 0) {
        toast.info("No records available to export.");
        return;
      }
      const headers = Object.keys(rows[0]!);
      const lines = [
        headers.map((h) => escapeCsvCell(h)).join(","),
        ...rows.map((r) => headers.map((h) => escapeCsvCell(r[h] ?? "")).join(",")),
      ];
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ument-${scope}-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Exported ${rows.length} rows to CSV.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "CSV export failed.");
    } finally {
      setExporting(false);
    }
  };

  const handleExcelExport = async () => {
    const db = getFirestoreDb();
    if (!db || !user) return;
    setExporting(true);
    try {
      const rows = await generateExportDataset(db, user.id, user.email, scope);
      if (rows.length === 0) {
        toast.info("No records available to export.");
        return;
      }
      const headers = Object.keys(rows[0]!);
      const worker = new Worker(new URL("../../workers/export.worker.ts", import.meta.url), {
        type: "module",
      });

      const buffer = await new Promise<ArrayBuffer>((resolve, reject) => {
        worker.onmessage = (e) => {
          worker.terminate();
          if (e.data.ok) resolve(e.data.buffer);
          else reject(new Error(e.data.error));
        };
        worker.onerror = (err) => {
          worker.terminate();
          reject(new Error(err.message || "Excel export worker encountered an error."));
        };
        worker.onmessageerror = () => {
          worker.terminate();
          reject(new Error("Excel export worker failed to transfer workbook data."));
        };
        worker.postMessage({
          sheetName: scope === "participants" ? "Participants" : "Submissions",
          columns: headers.map((h) => ({ header: h, key: h, width: 22 })),
          rows,
        });
      });

      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `ument-${scope}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 5000);
      toast.success(`Generated Excel workbook (${rows.length} rows) in Web Worker.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Excel export failed.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">CSV &amp; Excel Exports</h1>
        <p className="text-sm text-[#625B70]">
          Spreadsheet formula-injection sanitization and client-side Web Worker Excel generation.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Generate Export</CardTitle>
          <CardDescription>All export actions are recorded in administrative audit logs.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label>Export dataset</Label>
            <Select
              value={scope}
              onValueChange={(v) => setScope(v as "participants" | "submissions")}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="participants">
                  Participants, Personal Goals &amp; Final Eligibility
                </SelectItem>
                <SelectItem value="submissions">
                  Daily Submissions, µLearn Tasks &amp; Verification Status
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Button disabled={exporting} onClick={() => void handleCsvExport()}>
              <Download className="h-4 w-4" aria-hidden="true" />
              {exporting ? "Exporting..." : "Download CSV"}
            </Button>
            <Button variant="secondary" disabled={exporting} onClick={() => void handleExcelExport()}>
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
              {exporting ? "Generating..." : "Download Excel (.xlsx)"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function AdminAnnouncementsPage() {
  const { user } = useAppAuth();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"normal" | "important" | "urgent">("normal");
  const [submitting, setSubmitting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: queryKeys.admin.announcements(PRIMARY_CHALLENGE_ID),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore not initialized.");
      const snap = await getDocs(
        query(collection(db, "announcements"), orderBy("createdAt", "desc"), limit(30))
      );
      return snap.docs.map((d) => {
        const raw = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          title: String(raw["title"] ?? ""),
          body: String(raw["body"] ?? ""),
          priority: String(raw["priority"] ?? "normal"),
          createdAt: raw["createdAt"] ? formatIstDateTime(new Date().toISOString()) : "",
        };
      });
    },
    staleTime: QUERY_STALE_TIMES.ANNOUNCEMENTS,
  });

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user) return;
    setSubmitting(true);
    try {
      await publishAdminAnnouncement({
        db,
        adminUid: user.id,
        adminEmail: user.email,
        input: {
          title: title.trim(),
          body: body.trim(),
          priority,
          publish: true,
        },
      });
      setTitle("");
      setBody("");
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.announcements(PRIMARY_CHALLENGE_ID),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.student.announcements(PRIMARY_CHALLENGE_ID),
        }),
      ]);
      toast.success("Announcement published to student feeds.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          Announcements &amp; Notifications
        </h1>
        <p className="text-sm text-[#625B70]">
          Publish official µLearn SBC notices to students’ dashboard announcements feed.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">New Announcement</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ann-title">Title</Label>
                <Input
                  id="ann-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Priority</Label>
                <Select
                  value={priority}
                  onValueChange={(v) => setPriority(v as "normal" | "important" | "urgent")}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="normal">Normal</SelectItem>
                    <SelectItem value="important">Important</SelectItem>
                    <SelectItem value="urgent">Urgent</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ann-body">Message</Label>
              <Textarea
                id="ann-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={submitting}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {submitting ? "Publishing..." : "Publish Announcement"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {isLoading ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : (
        <div className="space-y-3">
          {(data ?? []).map((a) => (
            <Card key={a.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#181322]">{a.title}</p>
                  <Badge variant={a.priority === "urgent" ? "error" : "purple"}>{a.priority}</Badge>
                </div>
                <p className="mt-1 text-sm text-[#625B70]">{a.body}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.admin.auditLogs(60),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore not initialized.");
      return fetchAdminAuditLogs(db);
    },
    staleTime: QUERY_STALE_TIMES.ADMIN_AUDIT,
  });

  if (isLoading) return <Skeleton className="h-80 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load audit logs"
        description="Retry."
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Administrative Audit Logs</h1>
        <p className="text-sm text-[#625B70]">
          Immutable record of application-level reviews, settings updates, exports, and incidents.
          (Direct Firebase Console role changes are governed by IAM access controls.)
        </p>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E7E0F0] bg-[#F9F7FD] text-[#625B70]">
              <tr>
                <th className="px-4 py-3">Timestamp (IST)</th>
                <th className="px-4 py-3">Actor</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Resource</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7E0F0]">
              {data.map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-3 whitespace-nowrap">{formatIstDateTime(l.createdAt)}</td>
                  <td className="px-4 py-3">{l.actorEmail ?? "System"}</td>
                  <td className="px-4 py-3 font-mono font-semibold text-[#6D28D9]">{l.action}</td>
                  <td className="px-4 py-3">
                    {l.resourceType} ({l.resourceId.slice(0, 12)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export function AdminSettingsPage() {
  const { user, refreshSession } = useAppAuth();
  const queryClient = useQueryClient();
  const challengeQuery = useChallengeSchedule(PRIMARY_CHALLENGE_ID);

  const incidentsQuery = useQuery({
    queryKey: queryKeys.admin.settings(PRIMARY_CHALLENGE_ID),
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db) throw new Error("Firestore not initialized.");
      return fetchAdminIncidents(db);
    },
    staleTime: QUERY_STALE_TIMES.ADMIN_AUDIT,
  });

  const isLoading = challengeQuery.isLoading || incidentsQuery.isLoading;
  const isError = challengeQuery.isError || incidentsQuery.isError;
  const refetch = () => Promise.all([challengeQuery.refetch(), incidentsQuery.refetch()]);
  const data =
    challengeQuery.data && incidentsQuery.data
      ? { challenge: challengeQuery.data.challenge, incidents: incidentsQuery.data }
      : undefined;

  const [name, setName] = useState("");
  const [activityStartDate, setActivityStartDate] = useState("");
  const [durationDays, setDurationDays] = useState("30");
  const [status, setStatus] = useState<ChallengeStatus>("registration_open");
  const [hashtagsText, setHashtagsText] = useState("");
  const [allowDisqualified, setAllowDisqualified] = useState(true);
  const [contactEmail, setContactEmail] = useState("");
  const [saving, setSaving] = useState(false);

  const [incTitle, setIncTitle] = useState("");
  const [incDesc, setIncDesc] = useState("");
  const [incSaving, setIncSaving] = useState(false);

  useEffect(() => {
    if (data?.challenge) {
      const c = data.challenge;
      setName(c.name);
      setActivityStartDate(c.activityStartDate ?? "");
      setDurationDays(String(c.durationDays));
      setStatus(c.status);
      setHashtagsText(c.requiredHashtags.join(" "));
      setAllowDisqualified(c.config.allowDisqualifiedSubmissions);
      setContactEmail(c.config.officialContactEmail ?? "");
    }
  }, [data?.challenge]);

  if (isLoading) return <Skeleton className="h-96 rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load settings"
        description="Retry."
        onRetry={() => void refetch()}
      />
    );
  }

  const rulesLocked = Boolean(
    data.challenge.rulesLockedAt ||
      ["active", "verification", "completed", "archived"].includes(data.challenge.status)
  );

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user) return;
    setSaving(true);
    try {
      await updateAdminChallengeSettings({
        db,
        adminUid: user.id,
        adminEmail: user.email,
        input: {
          name: name.trim(),
          status,
          ...(!rulesLocked
            ? {
                activityStartDate: activityStartDate.trim() || null,
                durationDays: Number(durationDays) || 30,
              }
            : {}),
          requiredHashtags: hashtagsText
            .split(/[\s,]+/)
            .map((s) => s.trim())
            .filter(Boolean),
          config: {
            allowDisqualifiedSubmissions: allowDisqualified,
            officialContactEmail: contactEmail.trim() || null,
          },
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.challenge.schedule(PRIMARY_CHALLENGE_ID),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.aggregates(PRIMARY_CHALLENGE_ID),
        }),
      ]);
      await refreshSession();
      toast.success("Programme settings & schedule saved to Firestore.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleRecordIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user) return;
    setIncSaving(true);
    try {
      const nowIso = new Date().toISOString();
      await recordAdminIncident({
        db,
        adminUid: user.id,
        adminEmail: user.email,
        input: {
          title: incTitle.trim(),
          description: incDesc.trim(),
          incidentStartAt: nowIso,
          incidentEndAt: nowIso,
        },
      });
      setIncTitle("");
      setIncDesc("");
      await refetch();
      toast.success("Incident logged to audit record.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to record incident.");
    } finally {
      setIncSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Programme Settings</h1>
        <p className="text-sm text-[#625B70]">
          Configure official AUDERE ’26 dates, required hashtags, and policy options. Start dates
          and duration lock once the challenge becomes active.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Challenge Configuration</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-name">Programme name</Label>
                <Input id="set-name" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Lifecycle status</Label>
                <Select value={status} onValueChange={(v) => setStatus(v as ChallengeStatus)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="draft">Draft</SelectItem>
                    <SelectItem value="registration_open">Registration Open</SelectItem>
                    <SelectItem value="registration_closed">Registration Closed</SelectItem>
                    <SelectItem value="active">Active (Locks Core Rules)</SelectItem>
                    <SelectItem value="verification">Verification</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="archived">Archived</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-start">Activity start date (YYYY-MM-DD IST)</Label>
                <Input
                  id="set-start"
                  type="date"
                  value={activityStartDate}
                  onChange={(e) => setActivityStartDate(e.target.value)}
                  disabled={rulesLocked}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-dur">Duration (days)</Label>
                <Input
                  id="set-dur"
                  type="number"
                  min={1}
                  max={90}
                  value={durationDays}
                  onChange={(e) => setDurationDays(e.target.value)}
                  disabled={rulesLocked}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-tags">Required hashtags (space separated)</Label>
                <Input
                  id="set-tags"
                  value={hashtagsText}
                  onChange={(e) => setHashtagsText(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-email">Official contact email (Optional)</Label>
                <Input
                  id="set-email"
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="ulearn@sbce.ac.in"
                />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3.5">
              <div>
                <p className="text-sm font-medium text-[#181322]">
                  Allow disqualified students to continue personal logging
                </p>
                <p className="text-xs text-[#625B70]">
                  Permits habit tracking without restoring official completion eligibility.
                </p>
              </div>
              <Switch checked={allowDisqualified} onCheckedChange={setAllowDisqualified} />
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Programme Configuration"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#B45309]">
            <ShieldAlert className="h-4 w-4" aria-hidden="true" />
            <CardTitle className="text-base">Platform Outage &amp; Incident Record</CardTitle>
          </div>
          <CardDescription>
            Auditable incident log for verified platform disruptions near submission deadlines.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleRecordIncident} className="space-y-3">
            <Input
              placeholder="Incident summary"
              value={incTitle}
              onChange={(e) => setIncTitle(e.target.value)}
              required
            />
            <Textarea
              placeholder="Description and organizer decision..."
              value={incDesc}
              onChange={(e) => setIncDesc(e.target.value)}
              required
            />
            <Button type="submit" variant="outline" disabled={incSaving}>
              {incSaving ? "Recording..." : "Record Incident"}
            </Button>
          </form>

          {data.incidents.length > 0 && (
            <div className="space-y-2 border-t border-[#E7E0F0] pt-3 text-xs">
              {data.incidents.map((inc) => (
                <div key={inc.id} className="rounded-lg border border-[#E7E0F0] p-3">
                  <p className="font-semibold text-[#181322]">{inc.title}</p>
                  <p className="mt-1 text-[#625B70]">{inc.description}</p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
