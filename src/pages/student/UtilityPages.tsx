import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { formatInTimeZone } from "date-fns-tz";
import {
  AlertCircle,
  Award,
  BarChart2,
  Bell,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  FileText,
  Info,
  ListChecks,
  Megaphone,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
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
import { queryKeys } from "@/lib/queryKeys";
import { useStudentDashboard } from "@/hooks/useStudentDashboard";
import { useAppAuth } from "@/providers/AuthProvider";
import { uploadMediaToCloudinary } from "@/services/cloudinary.service";
import {
  markStudentNotificationRead,
  type AnnouncementDoc,
  type StudentNotificationItem,
} from "@/services/dashboard.service";
import { optimizeImageForUpload } from "@/services/imageOptimization";
import { updateStudentProfileDetails } from "@/services/user.service";
import {
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
  DEFAULT_TIMEZONE,
} from "@shared/constants/programme";
import { toIstDateString } from "@shared/challenge-time";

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

function getNotificationVisualMeta(item: StudentNotificationItem) {
  const hay = `${item.type} ${item.title}`.toLowerCase();
  if (
    hay.includes("approved") ||
    hay.includes("verified") ||
    hay.includes("completed")
  ) {
    return {
      iconBg: "bg-[#E9F9EF] text-[#15803D]",
      Icon: CheckCircle2,
      pillText: "Approved",
      pillClass: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]",
      showPillCheck: true,
    };
  }
  if (hay.includes("reject") || hay.includes("missed") || hay.includes("broken")) {
    return {
      iconBg: "bg-[#FEE2E2] text-[#B91C1C]",
      Icon: AlertCircle,
      pillText: "Attention",
      pillClass: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
      showPillCheck: false,
    };
  }
  if (hay.includes("pending") || hay.includes("review") || hay.includes("reminder")) {
    return {
      iconBg: "bg-[#EFE7FD] text-[#6D28D9]",
      Icon: Clock,
      pillText: "Pending review",
      pillClass: "border-[#DDD6FE] bg-[#F3EEFC] text-[#6D28D9]",
      showPillCheck: false,
    };
  }
  return {
    iconBg: "bg-[#F3F1F8] text-[#4A4358]",
    Icon: Bell,
    pillText: null,
    pillClass: "",
    showPillCheck: false,
  };
}

function groupNotificationsByIstDate(
  items: StudentNotificationItem[],
  timeZone = DEFAULT_TIMEZONE,
): Array<{ groupLabel: string; items: StudentNotificationItem[] }> {
  const todayIst = toIstDateString(new Date(), timeZone);
  const groups = new Map<string, { label: string; items: StudentNotificationItem[] }>();

  for (const item of items) {
    const dateObj = new Date(item.createdAt);
    const key = toIstDateString(dateObj, timeZone);
    if (!groups.has(key)) {
      const label =
        key === todayIst
          ? `Today · ${formatInTimeZone(dateObj, timeZone, "d MMM")}`
          : formatInTimeZone(dateObj, timeZone, "d MMMM");
      groups.set(key, { label, items: [] });
    }
    groups.get(key)!.items.push(item);
  }

  return Array.from(groups.values()).map((g) => ({
    groupLabel: g.label,
    items: g.items,
  }));
}

export function NotificationsPage() {
  const { user } = useAppAuth();
  const queryClient = useQueryClient();
  const dash = useStudentDashboard();

  const [activeTab, setActiveTab] = useState<"all" | "unread" | "announcements">("all");
  const [selectedNotifId, setSelectedNotifId] = useState<string | null>(null);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const markRead = async (id: string) => {
    const db = getFirestoreDb();
    if (!db || !user?.id) return;
    try {
      await markStudentNotificationRead(db, user.id, id);
      queryClient.setQueryData(
        queryKeys.student.notifications(user.id),
        (prev: StudentNotificationItem[] | undefined) =>
          (prev ?? []).map((item) => (item.id === id ? { ...item, isRead: true } : item))
      );
    } catch {
      toast.error("Could not update notification status.");
    }
  };

  const markAllAsRead = async (unreadItems: StudentNotificationItem[]) => {
    const db = getFirestoreDb();
    if (!db || !user?.id || unreadItems.length === 0) return;
    setMarkingAll(true);
    try {
      await Promise.all(
        unreadItems.map((item) => markStudentNotificationRead(db, user.id, item.id)),
      );
      const unreadIds = new Set(unreadItems.map((i) => i.id));
      queryClient.setQueryData(
        queryKeys.student.notifications(user.id),
        (prev: StudentNotificationItem[] | undefined) =>
          (prev ?? []).map((item) =>
            unreadIds.has(item.id) ? { ...item, isRead: true } : item
          )
      );
      toast.success("All notifications marked as read.");
    } catch {
      toast.error("Could not mark all notifications as read.");
    } finally {
      setMarkingAll(false);
    }
  };

  if (dash.isLoading) return <Skeleton className="h-[520px] w-full rounded-[14px]" />;
  if (dash.isError || !dash.data) {
    return (
      <StatePanel
        variant="error"
        title="Unable to load notifications"
        description="Retry loading your alerts."
        onRetry={() => void dash.refetch()}
      />
    );
  }

  const { notifications, announcements, goal, challenge } = dash.data;
  const tz = challenge.timezone || DEFAULT_TIMEZONE;
  const unreadList = notifications.filter((n) => !n.isRead);
  const visibleNotifs = activeTab === "unread" ? unreadList : notifications;
  const groupedNotifs = groupNotificationsByIstDate(visibleNotifs, tz);

  const selectedNotif: StudentNotificationItem | null =
    visibleNotifs.find((n) => n.id === selectedNotifId) ?? visibleNotifs[0] ?? null;

  const selectedAnn: AnnouncementDoc | null =
    announcements.find((a) => a.id === selectedAnnId) ?? announcements[0] ?? null;

  const selectedMeta = selectedNotif ? getNotificationVisualMeta(selectedNotif) : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
          Notifications &amp; Feedback
        </h1>
        <p className="mt-1 text-[13.5px] leading-[19px] text-[#625B70]">
          Reminders, verification decisions and programme announcements.
        </p>
      </div>

      {/* Two-Pane Inbox Surface */}
      <div className="overflow-hidden rounded-[14px] border border-[#E7E0F0] bg-white">
        {/* Top Inbox Tab Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE6F0] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <span className="font-heading text-[15px] font-bold text-[#110D1B]">Inbox</span>
            <div role="tablist" aria-label="Notification filter tabs" className="flex flex-wrap items-center gap-x-4 gap-y-1.5 sm:gap-x-5">
              {[
                { id: "all" as const, label: "All" },
                { id: "unread" as const, label: `Unread (${unreadList.length})` },
                { id: "announcements" as const, label: "Announcements" },
              ].map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab.id)}
                    className={`relative cursor-pointer pb-1.5 text-[13px] transition-colors sm:-mb-[13px] sm:pb-3 ${
                      isActive
                        ? "border-b-2 border-[#6D28D9] font-semibold text-[#6D28D9]"
                        : "border-b-2 border-transparent font-medium text-[#625B70] hover:text-[#110D1B]"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={unreadList.length === 0 || markingAll}
            onClick={() => void markAllAsRead(unreadList)}
            className="inline-flex cursor-pointer items-center gap-1.5 text-[12.5px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{markingAll ? "Updating..." : "Mark all as read"}</span>
          </button>
        </div>

        {/* Inbox Body */}
        <div className="grid min-h-[460px] grid-cols-1 lg:grid-cols-12">
          {/* Left Master List */}
          <div className="ument-thin-scroll max-h-[540px] space-y-4 overflow-y-auto border-b border-[#EAE6F0] p-3.5 lg:col-span-5 lg:border-r lg:border-b-0">
            {activeTab === "announcements" ? (
              announcements.length === 0 ? (
                <div className="flex h-44 flex-col items-center justify-center text-center text-sm text-[#898394]">
                  No active announcements.
                </div>
              ) : (
                <div className="space-y-2">
                  {announcements.map((a) => {
                    const isSelected = selectedAnn?.id === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setSelectedAnnId(a.id)}
                        className={`flex w-full cursor-pointer items-start gap-3 rounded-[10px] p-3 text-left transition-colors ${
                          isSelected
                            ? "border-l-[3px] border-l-[#6D28D9] bg-[#F4EEFC]"
                            : "bg-white hover:bg-[#FAF8FE]"
                        }`}
                      >
                        <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#EFE7FD] text-[#6D28D9]">
                          <Megaphone className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-[11px] text-[#625B70]">
                            <span>µLearn SBC</span>
                            <span className="uppercase">{a.priority}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[13.5px] font-bold text-[#110D1B]">
                            {a.title}
                          </p>
                          <p className="mt-0.5 truncate text-[12px] text-[#625B70]">{a.body}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            ) : groupedNotifs.length === 0 ? (
              <div className="flex h-44 flex-col items-center justify-center text-center text-sm text-[#898394]">
                {activeTab === "unread"
                  ? "All caught up — no unread notifications."
                  : "You have no notifications yet."}
              </div>
            ) : (
              groupedNotifs.map((group) => (
                <div key={group.groupLabel} className="space-y-1.5">
                  <p className="px-1.5 text-[11.5px] font-semibold text-[#625B70]">
                    {group.groupLabel}
                  </p>
                  <div className="space-y-1.5">
                    {group.items.map((n) => {
                      const isSelected = selectedNotif?.id === n.id;
                      const meta = getNotificationVisualMeta(n);
                      const ItemIcon = meta.Icon;
                      return (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => setSelectedNotifId(n.id)}
                          className={`flex w-full cursor-pointer items-start gap-3 rounded-[10px] p-3 text-left transition-colors ${
                            isSelected
                              ? "border-l-[3px] border-l-[#6D28D9] bg-[#F4EEFC]"
                              : "bg-white hover:bg-[#FAF8FE]"
                          }`}
                        >
                          <span
                            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] ${meta.iconBg}`}
                          >
                            <ItemIcon className="h-4 w-4" aria-hidden="true" />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-medium text-[#625B70]">
                                µLearn SBC
                              </span>
                              <span className="text-[11px] text-[#898394] tabular-nums">
                                {formatInTimeZone(new Date(n.createdAt), tz, "hh:mm a")}
                              </span>
                            </div>

                            <div className="mt-0.5 flex items-center justify-between gap-2">
                              <p className="truncate text-[13.5px] font-bold text-[#110D1B]">
                                {n.title}
                              </p>
                              {!n.isRead && (
                                <span
                                  aria-label="Unread"
                                  className="h-2 w-2 shrink-0 rounded-full bg-[#6D28D9]"
                                />
                              )}
                            </div>

                            <p className="mt-0.5 truncate text-[12px] text-[#625B70]">
                              {n.message}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Right Detail Reader */}
          <div className="min-w-0 p-4 sm:p-6 lg:col-span-7 lg:p-8">
            {activeTab === "announcements" ? (
              selectedAnn ? (
                <div>
                  <h2 className="font-heading text-[22px] leading-[28px] font-bold text-[#110D1B]">
                    {selectedAnn.title}
                  </h2>
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECF7] pb-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#EFE7FD] text-[#6D28D9]">
                        <Megaphone className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div>
                        <p className="text-[13px] font-semibold text-[#181322]">µLearn SBC</p>
                        <p className="text-[11.5px] text-[#625B70]">
                          {formatInTimeZone(
                            new Date(selectedAnn.publishedAt ?? selectedAnn.createdAt),
                            tz,
                            "d MMM yyyy · hh:mm a",
                          )}{" "}
                          IST
                        </p>
                      </div>
                    </div>
                    <Badge variant={selectedAnn.priority === "urgent" ? "error" : "purple"}>
                      {selectedAnn.priority}
                    </Badge>
                  </div>
                  <p className="mt-5 whitespace-pre-wrap text-[14px] leading-[22px] text-[#181322]">
                    {selectedAnn.body}
                  </p>
                </div>
              ) : (
                <div className="flex h-full items-center justify-center text-sm text-[#898394]">
                  Select an announcement to view details.
                </div>
              )
            ) : selectedNotif && selectedMeta ? (
              <div>
                <h2 className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-[#110D1B]">
                  {selectedNotif.title}
                </h2>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#F0ECF7] pb-4">
                  <div className="flex items-center gap-3">
                    <span
                      className={`flex h-9 w-9 items-center justify-center rounded-[10px] ${selectedMeta.iconBg}`}
                    >
                      <selectedMeta.Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <p className="text-[13px] font-semibold text-[#181322]">µLearn SBC</p>
                      <p className="text-[11.5px] text-[#625B70] tabular-nums">
                        {formatInTimeZone(
                          new Date(selectedNotif.createdAt),
                          tz,
                          "d MMM yyyy · hh:mm a",
                        )}{" "}
                        IST
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {selectedMeta.pillText && (
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium ${selectedMeta.pillClass}`}
                      >
                        {selectedMeta.showPillCheck && (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{selectedMeta.pillText}</span>
                      </span>
                    )}
                    {!selectedNotif.isRead && (
                      <button
                        type="button"
                        onClick={() => void markRead(selectedNotif.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#E7E0F0] bg-white px-3 py-1 text-[12px] font-medium text-[#181322] transition-colors hover:bg-[#F9F7FD]"
                      >
                        <Check className="h-3.5 w-3.5 text-[#4A4358]" aria-hidden="true" />
                        <span>Mark read</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-5 space-y-3 text-[14px] leading-[22px] text-[#181322]">
                  <p>{selectedNotif.message}</p>
                  {(selectedNotif.title.toLowerCase().includes("goal") ||
                    selectedNotif.resourceType === "personal_goal") && (
                    <p className="text-[#4A4358]">
                      Daily submissions unlock during active windows.
                    </p>
                  )}
                </div>

                {/* Contextual Action Card */}
                {goal &&
                  (selectedNotif.resourceType === "personal_goal" ||
                    selectedNotif.title.toLowerCase().includes("goal")) && (
                    <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#E7E0F0] bg-white px-4 py-3.5">
                      <div>
                        <p className="text-[11.5px] font-medium text-[#625B70]">Personal goal</p>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="font-heading text-[15px] font-bold text-[#110D1B]">
                            {goal.title}
                          </span>
                          {goal.verificationStatus === "approved" && (
                            <CheckCircle2
                              className="h-4 w-4 text-[#15803D]"
                              aria-label="Approved"
                            />
                          )}
                        </div>
                      </div>
                      <Link
                        to="/student/goal"
                        className="text-[13px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] sm:border-l sm:border-[#F0ECF7] sm:pl-4"
                      >
                        View personal goal →
                      </Link>
                    </div>
                  )}

                {selectedNotif.resourceType === "submission" && selectedNotif.resourceId && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#E7E0F0] bg-white px-4 py-3.5">
                    <div>
                      <p className="text-[11.5px] font-medium text-[#625B70]">Daily submission</p>
                      <p className="mt-0.5 font-heading text-[15px] font-bold text-[#110D1B]">
                        Review activity submission
                      </p>
                    </div>
                    <Link
                      to={`/student/submissions/${selectedNotif.resourceId}`}
                      className="text-[13px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] sm:border-l sm:border-[#F0ECF7] sm:pl-4"
                    >
                      Inspect submission →
                    </Link>
                  </div>
                )}

                {selectedNotif.resourceType === "challenge_day" && (
                  <div className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-[12px] border border-[#E7E0F0] bg-white px-4 py-3.5">
                    <div>
                      <p className="text-[11.5px] font-medium text-[#625B70]">
                        Submission window open
                      </p>
                      <p className="mt-0.5 font-heading text-[15px] font-bold text-[#110D1B]">
                        Log your daily activity before midnight IST
                      </p>
                    </div>
                    <Link
                      to="/student/submit"
                      className="text-[13px] font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] sm:border-l sm:border-[#F0ECF7] sm:pl-4"
                    >
                      Open Daily Submit →
                    </Link>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#898394]">
                Select a notification on the left to inspect its details.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ResultPage() {
  const dash = useStudentDashboard();

  if (dash.isLoading) return <Skeleton className="h-[520px] w-full rounded-[14px]" />;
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

  const { challenge, consistency } = dash.data;
  const totalDays = consistency.totalDays || 30;
  const remainingDays = Math.max(0, totalDays - consistency.verifiedDays);
  const allSubmittedOnTime =
    consistency.submittedDays >= totalDays && consistency.missedDays === 0;
  const allVerified = consistency.verifiedDays >= totalDays;
  const noUnresolvedRejections =
    consistency.submittedDays >= totalDays && consistency.rejectedDays === 0;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#110D1B] sm:text-[28px] sm:leading-[34px]">
          {challenge.name} Programme Result
        </h1>
        <p className="mt-1 text-[13.5px] leading-[19px] text-[#625B70]">
          Track your completion progress and official eligibility.
        </p>
      </div>

      {/* Top Split: Completion Eligibility + Submission Summary */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="flex flex-col justify-between rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Award className="h-5 w-5 text-[#6D28D9]" aria-hidden="true" />
                <h2 className="font-heading text-[16px] font-bold text-[#110D1B]">
                  Completion eligibility
                </h2>
              </div>
              <EligibilityBadge status={consistency.eligibilityStatus} />
            </div>
            <p className="mt-2.5 text-[13px] leading-[19px] text-[#4A4358]">
              {consistency.eligibilityReason}
            </p>
          </div>

          <div className="mt-5">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <p className="font-heading text-[30px] leading-[36px] font-bold text-[#110D1B] tabular-nums">
                  {consistency.verifiedDays} / {totalDays}
                </p>
                <p className="text-[12px] font-medium text-[#625B70]">Days verified</p>
              </div>
              <span className="font-heading text-[22px] font-bold text-[#110D1B] tabular-nums">
                {consistency.verifiedCompletionPercent}%
              </span>
            </div>

            <Progress
              value={consistency.verifiedCompletionPercent}
              className="mt-3 h-2.5 bg-[#EFEAF8]"
              indicatorClassName={allVerified ? "bg-[#15803D]" : undefined}
            />

            <p className="mt-2 text-[12px] text-[#625B70] tabular-nums">
              {remainingDays === 0
                ? "All 30 challenge days verified."
                : `${remainingDays} verified ${remainingDays === 1 ? "day" : "days"} remaining`}
            </p>
          </div>
        </div>

        <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#6D28D9]" aria-hidden="true" />
            <h2 className="font-heading text-[16px] font-bold text-[#110D1B]">
              Submission summary
            </h2>
          </div>

          <dl className="mt-4 divide-y divide-[#F0ECF7] text-[13px]">
            {[
              { label: "Submitted days", val: `${consistency.submittedDays} / ${totalDays}` },
              { label: "Verified days", val: `${consistency.verifiedDays} / ${totalDays}` },
              { label: "Pending review", val: String(consistency.pendingReviewDays) },
              { label: "Missed days", val: String(consistency.missedDays) },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between py-2.5">
                <dt className="text-[#4A4358]">{row.label}</dt>
                <dd className="font-semibold text-[#110D1B] tabular-nums">{row.val}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Consistency & Activity Card */}
      <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <BarChart2 className="h-5 w-5 text-[#6D28D9]" aria-hidden="true" />
          <h2 className="font-heading text-[16px] font-bold text-[#110D1B]">
            Consistency &amp; activity
          </h2>
        </div>

        <div className="mt-4 grid grid-cols-1 divide-y divide-[#F0ECF7] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="py-3 first:pt-0 sm:py-0 sm:pr-4">
            <p className="text-[12px] font-medium text-[#625B70]">Current streak</p>
            <p className="mt-1 font-heading text-[22px] font-bold text-[#110D1B] tabular-nums">
              {consistency.currentStreak} days
            </p>
          </div>
          <div className="py-3 sm:px-6 sm:py-0">
            <p className="text-[12px] font-medium text-[#625B70]">Longest streak</p>
            <p className="mt-1 font-heading text-[22px] font-bold text-[#110D1B] tabular-nums">
              {consistency.longestStreak} days
            </p>
          </div>
          <div className="py-3 last:pb-0 sm:py-0 sm:pl-6">
            <p className="text-[12px] font-medium text-[#625B70]">µLearn tasks reported</p>
            <p className="mt-1 font-heading text-[22px] font-bold text-[#110D1B] tabular-nums">
              {consistency.totalMulearnTasks}
            </p>
          </div>
        </div>
      </div>

      {/* Completion Requirements Checklist */}
      <div className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6">
        <div className="flex items-center gap-2">
          <ListChecks className="h-5 w-5 text-[#6D28D9]" aria-hidden="true" />
          <h2 className="font-heading text-[16px] font-bold text-[#110D1B]">
            Completion requirements
          </h2>
        </div>

        <ul className="mt-3 divide-y divide-[#F0ECF7] text-[13.5px] text-[#181322]">
          {[
            {
              label: "Submit all 30 daily activities on time",
              done: allSubmittedOnTime,
              failed: consistency.missedDays > 0,
            },
            {
              label: "Receive manual verification from µLearn SBC",
              done: allVerified,
              failed: false,
            },
            {
              label: "Have no unresolved rejections",
              done: noUnresolvedRejections,
              failed: consistency.rejectedDays > 0,
            },
          ].map((req) => (
            <li key={req.label} className="flex items-center gap-3 py-3">
              {req.done ? (
                <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-[#15803D]" aria-hidden="true" />
              ) : req.failed ? (
                <AlertCircle className="h-4.5 w-4.5 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              ) : (
                <Circle className="h-4.5 w-4.5 shrink-0 text-[#9CA3AF]" aria-hidden="true" />
              )}
              <span>{req.label}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Bottom Outcome Notice Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#E7E0F0] bg-white px-4 py-3 text-[12.5px]">
        <div className="flex items-center gap-2.5 text-[#4A4358]">
          <Info className="h-4 w-4 shrink-0 text-[#6D28D9]" aria-hidden="true" />
          <span>
            Official programme outcomes, including consideration for the IBS Software office visit,
            are subject to µLearn SBC eligibility criteria.
          </span>
        </div>
        <Link
          to="/student/submissions"
          className="shrink-0 font-semibold text-[#6D28D9] transition-colors hover:text-[#5B21B6] hover:underline"
        >
          View my submissions
        </Link>
      </div>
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
