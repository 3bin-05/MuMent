import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  UserCheck,
  UserMinus,
  Users,
  UserX,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage, getInitials } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { StatePanel } from "@/components/shared/StatePanel";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useAppAuth } from "@/providers/AuthProvider";
import {
  allocateMentors,
  demoteMentor,
  fetchAdminMentors,
  fetchAdminMentorStudents,
  promoteUserToMentor,
  searchMentorCandidates,
  updateMentorStatus,
  type RedistributionPreview,
} from "@/services/mentor.service";
import type { MentorDoc } from "@shared/types/domain";

export function AdminMentorsPage() {
  const { getAccessToken } = useAppAuth();
  const queryClient = useQueryClient();

  const [addOpen, setAddOpen] = useState(false);
  const [candidateSearch, setCandidateSearch] = useState("");
  const [promotingUid, setPromotingUid] = useState<string | null>(null);
  const [newMentorAvailable, setNewMentorAvailable] = useState(true);

  const [redistributeOpen, setRedistributeOpen] = useState(false);
  const [redistributeScope, setRedistributeScope] = useState<"unassigned" | "all">("unassigned");
  const [previewPlan, setPreviewPlan] = useState<RedistributionPreview | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [applyingPlan, setApplyingPlan] = useState(false);

  const [viewStudentsMentor, setViewStudentsMentor] = useState<MentorDoc | null>(null);
  const [demoteTarget, setDemoteTarget] = useState<MentorDoc | null>(null);
  const [reassignOnDemoteTo, setReassignOnDemoteTo] = useState<string>("");
  const [demoting, setDemoting] = useState(false);
  const [busyMentorId, setBusyMentorId] = useState<string | null>(null);

  const mentorsQuery = useQuery({
    queryKey: queryKeys.admin.mentors,
    queryFn: () => fetchAdminMentors(getAccessToken),
    staleTime: QUERY_STALE_TIMES.ADMIN_QUEUE,
    refetchOnWindowFocus: false,
  });

  const candidatesQuery = useQuery({
    queryKey: queryKeys.admin.mentorCandidates(candidateSearch.trim()),
    queryFn: () => searchMentorCandidates(getAccessToken, candidateSearch.trim()),
    enabled: addOpen,
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const mentorStudentsQuery = useQuery({
    queryKey: queryKeys.admin.mentorStudents(viewStudentsMentor?.uid ?? ""),
    queryFn: () => fetchAdminMentorStudents(getAccessToken, viewStudentsMentor!.uid),
    enabled: Boolean(viewStudentsMentor?.uid),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
  });

  const refreshMentors = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.admin.mentors });
  };

  const handlePromote = async (uid: string) => {
    setPromotingUid(uid);
    try {
      await promoteUserToMentor(getAccessToken, {
        uid,
        isActive: true,
        availableForAssignment: newMentorAvailable,
      });
      toast.success("User promoted to mentor successfully.");
      await Promise.all([
        refreshMentors(),
        queryClient.invalidateQueries({ queryKey: ["admin", "mentor-candidates"] }),
      ]);
      setAddOpen(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to promote user.");
    } finally {
      setPromotingUid(null);
    }
  };

  const handleToggleActive = async (mentor: MentorDoc) => {
    setBusyMentorId(mentor.uid);
    try {
      await updateMentorStatus(getAccessToken, {
        uid: mentor.uid,
        isActive: !mentor.isActive,
        availableForAssignment: !mentor.isActive ? true : false,
      });
      toast.success(
        mentor.isActive ? "Mentor deactivated." : "Mentor activated and ready for reviews."
      );
      await refreshMentors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update mentor status.");
    } finally {
      setBusyMentorId(null);
    }
  };

  const handleToggleAvailability = async (mentor: MentorDoc) => {
    setBusyMentorId(mentor.uid);
    try {
      await updateMentorStatus(getAccessToken, {
        uid: mentor.uid,
        availableForAssignment: !mentor.availableForAssignment,
      });
      toast.success(
        mentor.availableForAssignment
          ? "Paused new assignments (existing students preserved)."
          : "Mentor is now available for new assignments."
      );
      await refreshMentors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update availability.");
    } finally {
      setBusyMentorId(null);
    }
  };

  const handlePreviewRedistribution = async (scope: "unassigned" | "all") => {
    setRedistributeScope(scope);
    setLoadingPlan(true);
    setPreviewPlan(null);
    try {
      const plan = await allocateMentors(getAccessToken, { mode: "preview", scope });
      setPreviewPlan(plan);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not generate allocation preview.");
    } finally {
      setLoadingPlan(false);
    }
  };

  const handleApplyRedistribution = async () => {
    setApplyingPlan(true);
    try {
      const result = await allocateMentors(getAccessToken, {
        mode: "apply",
        scope: redistributeScope,
      });
      toast.success(
        `Allocation updated (${result.appliedChanges ?? result.reassignedStudents ?? 0} students updated).`
      );
      setRedistributeOpen(false);
      setPreviewPlan(null);
      await refreshMentors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to apply redistribution.");
    } finally {
      setApplyingPlan(false);
    }
  };

  const handleConfirmDemote = async () => {
    if (!demoteTarget) return;
    setDemoting(true);
    try {
      const res = await demoteMentor(getAccessToken, {
        uid: demoteTarget.uid,
        reassignToMentorId: reassignOnDemoteTo || null,
      });
      toast.success(
        `Mentor privileges removed. ${res.reassignedStudents} student(s) reassigned safely.`
      );
      setDemoteTarget(null);
      setReassignOnDemoteTo("");
      await refreshMentors();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to remove mentor privileges.");
    } finally {
      setDemoting(false);
    }
  };

  const handleReassignSingleStudent = async (studentUid: string, targetMentorId: string) => {
    try {
      await allocateMentors(getAccessToken, {
        mode: "apply",
        scope: "single",
        studentUids: [studentUid],
        targetMentorId: targetMentorId || null,
      });
      toast.success("Student reassigned.");
      await Promise.all([
        refreshMentors(),
        queryClient.invalidateQueries({
          queryKey: queryKeys.admin.mentorStudents(viewStudentsMentor?.uid ?? ""),
        }),
      ]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to reassign student.");
    }
  };

  if (mentorsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72 rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
        <Skeleton className="h-72 rounded-xl" />
      </div>
    );
  }

  if (mentorsQuery.isError || !mentorsQuery.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load mentor management"
        description={
          mentorsQuery.error instanceof Error ? mentorsQuery.error.message : "Server error."
        }
        onRetry={() => void mentorsQuery.refetch()}
      />
    );
  }

  const { mentors, summary } = mentorsQuery.data;
  const activeMentorOptions = mentors.filter((m) => m.isActive);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#181322]">Mentors</h1>
          <p className="mt-1 text-sm text-[#625B70]">
            Manage authorized reviewers, balance student allocations, and monitor pending queues.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            onClick={() => {
              setRedistributeOpen(true);
              void handlePreviewRedistribution("unassigned");
            }}
          >
            <Shuffle className="h-4 w-4" aria-hidden="true" />
            Allocate / Redistribute
          </Button>
          <Button onClick={() => setAddOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Mentor
          </Button>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        {[
          { label: "Total mentors", value: summary.totalMentors, sub: `${summary.activeMentors} active · ${summary.inactiveMentors} inactive` },
          { label: "Assigned students", value: summary.assignedStudents, sub: `${summary.unassignedStudents} unassigned (admin fallback)` },
          { label: "Pending reviews", value: summary.pendingSubmissionReviews + summary.pendingGoalReviews, sub: `${summary.pendingSubmissionReviews} submissions · ${summary.pendingGoalReviews} goals` },
          { label: "Completed reviews", value: summary.totalApprovedReviews + summary.totalRejectedReviews, sub: `${summary.totalApprovedReviews} approved · ${summary.totalRejectedReviews} rejected` },
        ].map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="p-4 sm:p-5">
              <p className="text-xs font-medium text-[#625B70]">{kpi.label}</p>
              <p className="mt-1 font-heading text-2xl font-bold text-[#181322] tabular-nums">
                {kpi.value}
              </p>
              <p className="mt-1 text-xs text-[#625B70]">{kpi.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Mentors List */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="text-base">Authorized mentors</CardTitle>
          <Button variant="ghost" size="sm" onClick={() => void refreshMentors()}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {mentors.length === 0 ? (
            <StatePanel
              variant="empty"
              title="No mentors configured yet"
              description="Promote an existing registered user to distribute personal goal and daily submission reviews. Until then, all reviews enter the administrator fallback queue."
              action={
                <Button onClick={() => setAddOpen(true)}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add Mentor
                </Button>
              }
            />
          ) : (
            <div className="divide-y divide-[#E7E0F0]">
              {mentors.map((mentor) => (
                <div
                  key={mentor.uid}
                  className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex items-start gap-3">
                    <Avatar className="h-10 w-10 shrink-0">
                      {mentor.avatarUrl ? (
                        <AvatarImage src={mentor.avatarUrl} alt={mentor.fullName ?? mentor.email} />
                      ) : null}
                      <AvatarFallback className="text-xs font-semibold">
                        {getInitials(mentor.fullName || mentor.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-heading text-sm font-bold text-[#181322]">
                          {mentor.fullName || mentor.email}
                        </p>
                        <Badge variant={mentor.isActive ? "success" : "error"}>
                          {mentor.isActive ? "Active" : "Inactive"}
                        </Badge>
                        {mentor.isActive && !mentor.availableForAssignment && (
                          <Badge variant="warning">Paused new assignments</Badge>
                        )}
                      </div>
                      <p className="truncate text-xs text-[#625B70]">{mentor.email}</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4A4358] tabular-nums">
                        <span>
                          <strong>{mentor.assignedStudentCount}</strong> students
                        </span>
                        <span>
                          <strong>{mentor.pendingSubmissionCount}</strong> pending subs
                        </span>
                        <span>
                          <strong>{mentor.pendingGoalCount}</strong> pending goals
                        </span>
                        <span className="text-[#15803D]">
                          <strong>{mentor.totalApprovedReviews}</strong> approved
                        </span>
                        <span className="text-[#B91C1C]">
                          <strong>{mentor.totalRejectedReviews}</strong> rejected
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewStudentsMentor(mentor)}
                    >
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Students
                    </Button>
                    {mentor.isActive && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busyMentorId === mentor.uid}
                        onClick={() => void handleToggleAvailability(mentor)}
                      >
                        {mentor.availableForAssignment ? "Pause assignments" : "Resume assignments"}
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={busyMentorId === mentor.uid}
                      onClick={() => void handleToggleActive(mentor)}
                    >
                      {mentor.isActive ? (
                        <>
                          <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                          Deactivate
                        </>
                      ) : (
                        <>
                          <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Activate
                        </>
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-[#B91C1C] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      onClick={() => {
                        setDemoteTarget(mentor);
                        setReassignOnDemoteTo("");
                      }}
                    >
                      <UserMinus className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Mentor Searchable Modal */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Mentor</DialogTitle>
            <DialogDescription>
              Search existing registered users by name, email, or µ-ID and promote them to mentor.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#625B70]"
              />
              <Input
                value={candidateSearch}
                onChange={(e) => setCandidateSearch(e.target.value)}
                placeholder="Search name, email, or µ-ID..."
                className="pl-9"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#4A4358]">
              <input
                type="checkbox"
                checked={newMentorAvailable}
                onChange={(e) => setNewMentorAvailable(e.target.checked)}
                className="h-4 w-4 accent-[#6D28D9]"
              />
              Make available for automatic student allocation immediately
            </label>

            <div className="max-h-72 overflow-y-auto divide-y divide-[#E7E0F0] rounded-lg border border-[#E7E0F0]">
              {candidatesQuery.isLoading ? (
                <div className="p-4 text-center text-sm text-[#625B70]">Searching users...</div>
              ) : (candidatesQuery.data?.candidates ?? []).length === 0 ? (
                <div className="p-4 text-center text-sm text-[#625B70]">
                  No eligible registered users found.
                </div>
              ) : (
                (candidatesQuery.data?.candidates ?? []).map((u) => (
                  <div
                    key={u.uid}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#181322]">
                        {u.fullName || u.email}
                      </p>
                      <p className="truncate text-xs text-[#625B70]">
                        {u.email}
                        {u.muId ? ` · ${u.muId}` : ""}
                      </p>
                    </div>
                    {u.role === "mentor" ? (
                      <Badge variant="purple">Already mentor</Badge>
                    ) : (
                      <Button
                        size="sm"
                        disabled={promotingUid === u.uid}
                        onClick={() => void handlePromote(u.uid)}
                      >
                        {promotingUid === u.uid ? "Promoting..." : "Promote"}
                      </Button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Allocation / Redistribution Preview Modal */}
      <Dialog open={redistributeOpen} onOpenChange={setRedistributeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Allocate &amp; Redistribute Students</DialogTitle>
            <DialogDescription>
              Preview balanced least-loaded distribution across active available mentors before
              applying changes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex gap-2">
              <Button
                variant={redistributeScope === "unassigned" ? "default" : "outline"}
                size="sm"
                onClick={() => void handlePreviewRedistribution("unassigned")}
              >
                Unassigned only
              </Button>
              <Button
                variant={redistributeScope === "all" ? "default" : "outline"}
                size="sm"
                onClick={() => void handlePreviewRedistribution("all")}
              >
                Rebalance all students
              </Button>
            </div>

            {loadingPlan ? (
              <Skeleton className="h-32 w-full rounded-lg" />
            ) : previewPlan?.mentorCounts ? (
              <div className="space-y-2 rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-4">
                <p className="text-xs font-semibold text-[#181322]">
                  Proposed changes: {previewPlan.proposedChanges ?? 0} student assignment(s)
                </p>
                <div className="divide-y divide-[#E7E0F0] text-sm">
                  {previewPlan.mentorCounts.map((mc) => (
                    <div key={mc.uid} className="flex items-center justify-between py-2">
                      <span className="truncate font-medium text-[#181322]">
                        {mc.fullName || mc.email}
                      </span>
                      <span className="tabular-nums text-xs text-[#625B70]">
                        {mc.before} → <strong className="text-[#6D28D9]">{mc.after}</strong>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#625B70]">
                Activate at least one mentor to preview allocation.
              </p>
            )}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRedistributeOpen(false)}>
                Cancel
              </Button>
              <Button
                disabled={applyingPlan || !previewPlan || (previewPlan.proposedChanges ?? 0) === 0}
                onClick={() => void handleApplyRedistribution()}
              >
                {applyingPlan ? "Applying..." : "Apply allocation"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Assigned Students Drawer/Dialog */}
      <Dialog
        open={Boolean(viewStudentsMentor)}
        onOpenChange={(o) => !o && setViewStudentsMentor(null)}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              Students assigned to {viewStudentsMentor?.fullName || viewStudentsMentor?.email}
            </DialogTitle>
            <DialogDescription>
              Reassign individual students cleanly — historical review records remain untouched.
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-80 overflow-y-auto divide-y divide-[#E7E0F0] rounded-lg border border-[#E7E0F0]">
            {mentorStudentsQuery.isLoading ? (
              <div className="p-4 text-center text-sm text-[#625B70]">Loading students...</div>
            ) : (mentorStudentsQuery.data?.students ?? []).length === 0 ? (
              <div className="p-4 text-center text-sm text-[#625B70]">
                No students currently assigned.
              </div>
            ) : (
              (mentorStudentsQuery.data?.students ?? []).map((st) => (
                <div key={st.uid} className="flex flex-wrap items-center justify-between gap-2 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#181322]">
                      {st.fullName || st.email}
                    </p>
                    <p className="truncate text-xs text-[#625B70]">{st.email}</p>
                  </div>
                  <select
                    aria-label={`Reassign ${st.fullName || st.email}`}
                    defaultValue={viewStudentsMentor?.uid ?? ""}
                    onChange={(e) => void handleReassignSingleStudent(st.uid, e.target.value)}
                    className="h-8 rounded-md border border-[#E7E0F0] bg-white px-2 text-xs text-[#181322]"
                  >
                    <option value="">Admin fallback (unassigned)</option>
                    {activeMentorOptions.map((m) => (
                      <option key={m.uid} value={m.uid}>
                        {m.fullName || m.email}
                      </option>
                    ))}
                  </select>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Demote Mentor Confirmation Dialog */}
      <Dialog open={Boolean(demoteTarget)} onOpenChange={(o) => !o && setDemoteTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Remove mentor privileges?</DialogTitle>
            <DialogDescription>
              {demoteTarget?.fullName || demoteTarget?.email} will immediately lose review access.
              All past review records are preserved.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <label htmlFor="demote-reassign" className="block text-xs font-semibold text-[#181322]">
              Reassign {demoteTarget?.assignedStudentCount ?? 0} assigned student(s) &amp; pending
              reviews to:
            </label>
            <select
              id="demote-reassign"
              value={reassignOnDemoteTo}
              onChange={(e) => setReassignOnDemoteTo(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E7E0F0] bg-white px-3 text-sm text-[#181322]"
            >
              <option value="">Administrator fallback queue (unassigned)</option>
              {activeMentorOptions
                .filter((m) => m.uid !== demoteTarget?.uid)
                .map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.fullName || m.email}
                  </option>
                ))}
            </select>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setDemoteTarget(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={demoting}
                onClick={() => void handleConfirmDemote()}
              >
                {demoting ? "Removing..." : "Remove mentor role"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
