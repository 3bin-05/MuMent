import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Lock, Target } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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
import { VerificationStatusBadge } from "@/components/shared/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { queryKeys } from "@/lib/queryKeys";
import { useAppAuth } from "@/providers/AuthProvider";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import {
  createPersonalGoal,
  revisePersonalGoal,
  subscribePersonalGoal,
  type PersonalGoalDoc,
} from "@/services/goal.service";
import { syncGoalMentorAssignment } from "@/services/mentor.service";
import { DEFAULT_GOAL_CATEGORIES } from "@shared/constants/programme";

export function PersonalGoalPage() {
  const { user, studentProfile, challenge, refreshSession, getAccessToken } = useAppAuth();
  const queryClient = useQueryClient();
  const enrollmentId = user ? `${PRIMARY_CHALLENGE_ID}_${user.id}` : "";

  const [goal, setGoal] = useState<PersonalGoalDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [expectedOutcome, setExpectedOutcome] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const db = getFirestoreDb();
    if (!db || !enrollmentId) {
      setLoading(false);
      return;
    }
    const unsub = subscribePersonalGoal(db, enrollmentId, (g) => {
      setGoal(g);
      if (user?.id) {
        queryClient.setQueryData(queryKeys.student.goal(user.id, enrollmentId), g);
      }
      if (g) {
        setTitle(g.title);
        setCategory(g.category);
        setDescription(g.description);
        setExpectedOutcome(g.expectedOutcome);
      }
      setLoading(false);
    });
    return () => unsub();
  }, [enrollmentId, queryClient, user?.id]);

  const locked = Boolean(
    goal?.verificationStatus === "approved" && !challenge?.config.allowGoalRevisionAfterApproval
  );

  if (loading) return <Skeleton className="h-80 w-full rounded-xl" />;

  const categories = challenge?.config.goalCategories ?? [...DEFAULT_GOAL_CATEGORIES];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user) return;
    setSubmitting(true);
    try {
      const payload = {
        title: title.trim(),
        category,
        description: description.trim(),
        expectedOutcome: expectedOutcome.trim(),
      };
      const studentDisplay = {
        studentName: user.fullName,
        studentEmail: user.email,
        studentMuId: studentProfile?.muId ?? null,
        studentDepartment: studentProfile?.department ?? null,
        studentDivision: studentProfile?.division ?? null,
      };
      let savedGoal: PersonalGoalDoc;
      if (goal) {
        savedGoal = await revisePersonalGoal({
          db,
          uid: user.id,
          enrollmentId,
          input: payload,
          studentDisplay,
        });
        toast.success("Personal goal updated and submitted for verification.");
      } else {
        savedGoal = await createPersonalGoal({
          db,
          uid: user.id,
          enrollmentId,
          input: payload,
          studentDisplay,
        });
        toast.success("Personal goal submitted for µLearn SBC verification.");
      }
      // Stamp assignedMentorId & route pending goal into assigned mentor's queue securely server-side
      await syncGoalMentorAssignment(getAccessToken, challenge?.id).catch(() => {});
      queryClient.setQueryData(queryKeys.student.goal(user.id, enrollmentId), savedGoal);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.student.notifications(user.id),
      });
      await refreshSession();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to save goal.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-[#181322]">Personal 30-Day Goal</h1>
          <p className="text-sm text-[#625B70]">
            Define one clear commitment you will work on every day for 30 days.
          </p>
        </div>
        {goal && <VerificationStatusBadge status={goal.verificationStatus} />}
      </div>

      {goal?.verificationStatus === "rejected" && (
        <div
          role="alert"
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]"
        >
          <p className="font-semibold">Goal revision requested by µLearn SBC</p>
          <p className="mt-1">{goal.reviewerRemarks || "Please clarify your goal details."}</p>
        </div>
      )}

      {locked && (
        <div className="flex items-center gap-3 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-sm text-[#15803D]">
          <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Your personal goal is approved and locked for AUDERE ’26. Daily submissions unlock during
            active challenge windows.
          </span>
        </div>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#6D28D9]">
            <Target className="h-5 w-5" aria-hidden="true" />
            <CardTitle>{goal ? "Goal Details" : "Create Your Personal Goal"}</CardTitle>
          </div>
          <CardDescription>
            Daily submissions remain locked until µLearn SBC approves your personal goal.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="goal-title">Goal title</Label>
                <Input
                  id="goal-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  disabled={locked}
                  placeholder="e.g. Build a full-stack Python & React portfolio project"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select value={category} onValueChange={setCategory} disabled={locked}>
                  <SelectTrigger aria-label="Goal category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goal-desc">Description of daily commitment</Label>
              <Textarea
                id="goal-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                disabled={locked}
                placeholder="Explain what daily action you will perform for 30 consecutive days..."
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="goal-outcome">Expected outcome after 30 days</Label>
              <Textarea
                id="goal-outcome"
                value={expectedOutcome}
                onChange={(e) => setExpectedOutcome(e.target.value)}
                disabled={locked}
                placeholder="What concrete milestone or deliverable will you have after Day 30?"
                required
              />
            </div>

            {!locked && (
              <Button type="submit" disabled={submitting || !category}>
                {submitting
                  ? "Saving..."
                  : goal
                    ? "Resubmit Personal Goal for Review"
                    : "Submit Personal Goal for Review"}
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {goal && goal.revisions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Revision History</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-[#625B70]">
            {goal.revisions.map((rev) => (
              <div
                key={rev.version}
                className="flex flex-col gap-1 rounded-lg border border-[#E7E0F0] px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span>
                  <strong className="text-[#181322]">v{rev.version}</strong> · {rev.title} (
                  {rev.category})
                </span>
                <span>{rev.verificationStatus.replace("_", " ")}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
