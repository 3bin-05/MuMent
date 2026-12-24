import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Award, Bell, Check, Megaphone, ShieldCheck, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { uploadMediaToCloudinary } from "@/services/cloudinary.service";
import {
  fetchStudentNotifications,
  markStudentNotificationRead,
} from "@/services/dashboard.service";
import { optimizeImageForUpload } from "@/services/imageOptimization";
import { updateStudentProfileDetails } from "@/services/user.service";
import {
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
} from "@shared/constants/programme";
import { formatIstDateTime } from "@shared/challenge-time";

export function ProfileEditPage() {
  const { user, studentProfile, challenge, getAccessToken, refreshSession } = useAppAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName ?? "");
  const [department, setDepartment] = useState(studentProfile?.department ?? "");
  const [division, setDivision] = useState(studentProfile?.division ?? "");
  const [academicYear, setAcademicYear] = useState(studentProfile?.academicYear ?? "");
  const [linkedinUrl, setLinkedinUrl] = useState(studentProfile?.linkedinUrl ?? "");
  const [contactNumber, setContactNumber] = useState(studentProfile?.contactNumber ?? "");
  const [avatarEvidenceId, setAvatarEvidenceId] = useState<string | null>(null);
  const [avatarSecureUrl, setAvatarSecureUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const departments = challenge?.config.eligibleDepartments ?? [...DEFAULT_ELIGIBLE_DEPARTMENTS];
  const divisions = challenge?.config.eligibleDivisions ?? [...DEFAULT_ELIGIBLE_DIVISIONS];

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const db = getFirestoreDb();
    if (!file || !db || !user?.id) return;
    try {
      const opt = await optimizeImageForUpload(file, "profile_avatar");
      const uploaded = await uploadMediaToCloudinary({
        db,
        uid: user.id,
        getIdToken: getAccessToken,
        file: opt,
        purpose: "profile_avatar",
      });
      setAvatarEvidenceId(uploaded.evidenceId);
      setAvatarSecureUrl(uploaded.secureUrl);
      toast.success("New profile picture uploaded. Save changes to apply.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload picture.");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const db = getFirestoreDb();
    if (!db || !user || !studentProfile) return;
    setSaving(true);
    try {
      await updateStudentProfileDetails({
        db,
        uid: user.id,
        email: user.email,
        muId: studentProfile.muId,
        avatarUrlOverride: avatarSecureUrl,
        input: {
          fullName: fullName.trim(),
          department,
          division,
          academicYear: academicYear.trim(),
          linkedinUrl: linkedinUrl.trim(),
          contactNumber: contactNumber.trim(),
          ...(avatarEvidenceId ? { avatarEvidenceId } : {}),
        },
      });
      await refreshSession();
      toast.success("Profile updated.");
      navigate("/student/profile");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Unable to update profile.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Edit Permitted Profile</h1>
        <p className="text-sm text-[#625B70]">
          Email, µ-ID, role, and eligibility status are protected and cannot be modified here.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Verified Email (Read-only)</Label>
                <Input value={user?.email ?? ""} disabled />
              </div>
              <div className="space-y-1.5">
                <Label>µ-ID (Read-only)</Label>
                <Input value={studentProfile?.muId ?? ""} disabled />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pe-name">Full name</Label>
              <Input
                id="pe-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Department</Label>
                <Select value={department} onValueChange={setDepartment}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {departments.map((d) => (
                      <SelectItem key={d} value={d}>
                        {d}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Division</Label>
                <Select value={division} onValueChange={setDivision}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {divisions.map((div) => (
                      <SelectItem key={div} value={div}>
                        {div}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pe-year">Academic year</Label>
              <Input
                id="pe-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pe-li">LinkedIn profile URL</Label>
              <Input
                id="pe-li"
                type="url"
                value={linkedinUrl}
                onChange={(e) => setLinkedinUrl(e.target.value)}
                placeholder="https://www.linkedin.com/in/your-handle"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pe-contact">Phone / WhatsApp contact number</Label>
              <Input
                id="pe-contact"
                type="tel"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label>Update profile photo</Label>
              <div>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#E7E0F0] bg-white px-4 py-2 text-sm font-medium hover:bg-[#F9F7FD]">
                  <Upload className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
                  Choose image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="sr-only"
                    onChange={handleAvatarChange}
                  />
                </label>
              </div>
            </div>

            <div className="flex gap-3 pt-2">
              <Button type="submit" disabled={saving}>
                {saving ? "Saving..." : "Save Profile"}
              </Button>
              <Button asChild variant="outline">
                <Link to="/student/profile">Cancel</Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export function NotificationsPage() {
  const { user, refreshSession } = useAppAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["student", "notifications", user?.id],
    queryFn: async () => {
      const db = getFirestoreDb();
      if (!db || !user?.id) throw new Error("Not signed in");
      return fetchStudentNotifications(db, user.id);
    },
    enabled: Boolean(user?.id),
  });

  const markRead = async (id: string) => {
    const db = getFirestoreDb();
    if (!db || !user?.id) return;
    try {
      await markStudentNotificationRead(db, user.id, id);
      await queryClient.invalidateQueries({ queryKey: ["student", "notifications"] });
      await refreshSession();
    } catch {
      toast.error("Could not update notification status.");
    }
  };

  if (isLoading) return <Skeleton className="h-80 w-full rounded-xl" />;
  if (isError || !data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load notifications"
        description="Retry loading your alerts."
        onRetry={() => void refetch()}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          Notifications &amp; Feedback
        </h1>
        <p className="text-sm text-[#625B70]">
          In-app reminders, verification decisions, and official µLearn SBC announcements.
        </p>
      </div>

      {data.announcements.length > 0 && (
        <Card className="border-[#DDD6FE]">
          <CardHeader>
            <div className="flex items-center gap-2 text-[#6D28D9]">
              <Megaphone className="h-4 w-4" aria-hidden="true" />
              <CardTitle className="text-base">Programme Announcements</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.announcements.map((a) => (
              <div key={a.id} className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold text-[#181322]">{a.title}</p>
                  <Badge variant={a.priority === "urgent" ? "error" : "purple"}>
                    {a.priority}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-[#625B70]">{a.body}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-[#6D28D9]" aria-hidden="true" />
            <CardTitle className="text-base">Personal Activity Alerts</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {data.notifications.length === 0 ? (
            <p className="text-sm text-[#898394]">You have no notifications yet.</p>
          ) : (
            data.notifications.map((n) => (
              <div
                key={n.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center ${
                  n.isRead ? "border-[#E7E0F0] bg-white" : "border-[#DDD6FE] bg-[#F9F7FD]"
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#181322]">{n.title}</p>
                  <p className="mt-1 text-xs text-[#625B70]">{n.message}</p>
                  <p className="mt-1 text-[11px] text-[#898394]">
                    {formatIstDateTime(n.createdAt)}
                  </p>
                </div>
                {!n.isRead && (
                  <Button variant="outline" size="sm" onClick={() => void markRead(n.id)}>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark read
                  </Button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function ResultPage() {
  const dash = useStudentDashboard();

  if (dash.isLoading) return <Skeleton className="h-80 w-full rounded-xl" />;
  if (dash.isError || !dash.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to compute programme result"
        description="Please try again."
        onRetry={() => void dash.refetch()}
      />
    );
  }

  const { consistency } = dash.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">
          AUDERE ’26 Programme Result
        </h1>
        <p className="text-sm text-[#625B70]">
          Authoritative completion eligibility computed from verified Firestore records.
        </p>
      </div>

      <Card className="border-[#DDD6FE]">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Award className="h-6 w-6 text-[#6D28D9]" aria-hidden="true" />
              <CardTitle>Completion Eligibility Status</CardTitle>
            </div>
            <EligibilityBadge status={consistency.eligibilityStatus} />
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <p className="text-sm text-[#181322]">{consistency.eligibilityReason}</p>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[
              { label: "Submitted Days", value: `${consistency.submittedDays} / ${consistency.totalDays || 30}` },
              { label: "Verified Days", value: `${consistency.verifiedDays} / ${consistency.totalDays || 30}` },
              { label: "Pending Review", value: `${consistency.pendingReviewDays}` },
              { label: "Missed Days", value: `${consistency.missedDays}` },
              { label: "Current / Longest Streak", value: `${consistency.currentStreak} / ${consistency.longestStreak} days` },
              { label: "µLearn Tasks Reported", value: `${consistency.totalMulearnTasks}` },
            ].map((item) => (
              <div key={item.label} className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3.5">
                <p className="text-xs text-[#625B70]">{item.label}</p>
                <p className="mt-1 font-heading text-lg font-bold tabular-nums text-[#181322]">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#E7E0F0] bg-white p-4 text-xs leading-relaxed text-[#625B70]">
            <strong className="text-[#181322]">Official outcome note:</strong> Successful µMENT
            completion requires all 30 daily submissions to be submitted on time and manually
            verified by µLearn SBC without unresolved rejections. Programme outcomes (including
            consideration for the IBS Software office visit) are governed by official µLearn SBC
            eligibility criteria.
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function SettingsPage() {
  const { user, signOut } = useAppAuth();
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-[#181322]">Account Preferences</h1>
        <p className="text-sm text-[#625B70]">Session identity and account security details.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#6D28D9]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <CardTitle className="text-base">Authenticated Identity</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-[#625B70]">
          <p>
            <strong className="text-[#181322]">Signed-in Email:</strong> {user?.email}
          </p>
          <p>
            <strong className="text-[#181322]">Account Role:</strong>{" "}
            <Badge variant="purple">{user?.role}</Badge>
          </p>
          <p>
            <strong className="text-[#181322]">Account Status:</strong> {user?.accountStatus}
          </p>
          <div className="pt-3">
            <Button
              variant="outline"
              onClick={async () => {
                await signOut();
                navigate("/");
              }}
            >
              Sign out of µMENT
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
