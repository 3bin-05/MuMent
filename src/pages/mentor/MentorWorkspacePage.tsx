import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatInTimeZone } from "date-fns-tz";
import { toast } from "sonner";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Search,
} from "lucide-react";
import { Avatar, AvatarFallback, getInitials } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { AttachmentPreview } from "@/components/shared/AttachmentPreview";
import { StatePanel } from "@/components/shared/StatePanel";
import { ApiClientError } from "@/lib/api";
import { QUERY_STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { useAppAuth } from "@/providers/AuthProvider";
import {
  fetchMentorDetail,
  fetchMentorQueue,
  fetchMentorSummary,
  submitGoalReview,
  submitSubmissionReview,
  type MentorGoalQueueItem,
  type MentorSubmissionDetail,
  type MentorSubmissionQueueItem,
} from "@/services/mentor.service";
import { DEFAULT_TIMEZONE } from "@shared/constants/programme";

export type MentorWorkspaceMode = "pending" | "approved" | "rejected";

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
  pending_review: {
    label: "Pending review",
    className: "border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]",
  },
  verified: {
    label: "Approved",
    className: "border-[#BBF7D0] bg-[#F0FDF4] text-[#168348]",
  },
  approved: {
    label: "Approved",
    className: "border-[#BBF7D0] bg-[#F0FDF4] text-[#168348]",
  },
  rejected: {
    label: "Rejected",
    className: "border-[#FECACA] bg-[#FEF2F2] text-[#C62828]",
  },
};

function formatIstShortTime(iso: string): string {
  try {
    return formatInTimeZone(new Date(iso), DEFAULT_TIMEZONE, "h:mm a");
  } catch {
    return "";
  }
}

function formatIstFull(iso: string): string {
  try {
    return `${formatInTimeZone(new Date(iso), DEFAULT_TIMEZONE, "d MMM yyyy · h:mm a")} IST`;
  } catch {
    return iso;
  }
}

const PAGE_SIZE = 20;

export function MentorWorkspacePage({ mode = "pending" }: { mode?: MentorWorkspaceMode }) {
  const { user, getAccessToken } = useAppAuth();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<"submissions" | "goals">("submissions");
  const [searchInput, setSearchInput] = useState("");
  const [sortOrder, setSortOrder] = useState<"oldest" | "newest">("oldest");
  const [dayFilter, setDayFilter] = useState("");
  const [cursorStack, setCursorStack] = useState<string[]>([""]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [skippedIds, setSkippedIds] = useState<Set<string>>(() => new Set());

  const currentCursor = cursorStack[cursorStack.length - 1] ?? "";
  const apiStatus =
    mode === "approved"
      ? activeTab === "goals"
        ? "approved"
        : "verified"
      : mode === "rejected"
        ? "rejected"
        : "pending_review";

  const { data: summary } = useQuery({
    queryKey: queryKeys.mentor.summary(user?.id),
    queryFn: () => fetchMentorSummary(getAccessToken),
    enabled: Boolean(user?.id),
    staleTime: QUERY_STALE_TIMES.MENTOR_SUMMARY,
    refetchOnWindowFocus: false,
  });

  const queueQuery = useQuery<{
    type: "submissions" | "goals";
    status: string;
    items: Array<MentorSubmissionQueueItem | MentorGoalQueueItem>;
    hasMore: boolean;
    nextCursor: string | null;
  }>({
    queryKey:
      activeTab === "submissions"
        ? queryKeys.mentor.submissions(
            user?.id,
            apiStatus,
            sortOrder,
            searchInput.trim(),
            dayFilter,
            currentCursor
          )
        : queryKeys.mentor.personalGoals(
            user?.id,
            apiStatus,
            sortOrder,
            searchInput.trim(),
            currentCursor
          ),
    queryFn: async () =>
      activeTab === "submissions"
        ? fetchMentorQueue<MentorSubmissionQueueItem>(getAccessToken, {
            type: "submissions",
            status: apiStatus,
            sort: sortOrder,
            search: searchInput.trim(),
            day: dayFilter,
            limit: PAGE_SIZE,
            cursor: currentCursor,
          })
        : fetchMentorQueue<MentorGoalQueueItem>(getAccessToken, {
            type: "goals",
            status: apiStatus,
            sort: sortOrder,
            search: searchInput.trim(),
            limit: PAGE_SIZE,
            cursor: currentCursor,
          }),
    enabled: Boolean(user?.id),
    staleTime: QUERY_STALE_TIMES.MENTOR_QUEUE,
    refetchOnWindowFocus: false,
  });

  const items = useMemo(() => queueQuery.data?.items ?? [], [queueQuery.data?.items]);
  const selectedItem = useMemo(() => {
    if (selectedId) {
      const found = items.find((it) => it.id === selectedId);
      if (found) return found;
    }
    const firstUnskipped = items.find((it) => !skippedIds.has(it.id));
    return firstUnskipped ?? items[0] ?? null;
  }, [items, selectedId, skippedIds]);

  // Fetch lazy detail (approved personal goal + attachment metadata + review history) ONLY for selected submission
  const detailQuery = useQuery({
    queryKey: queryKeys.mentor.detail(
      user?.id,
      activeTab === "goals" ? "goal" : "submission",
      selectedItem?.id ?? ""
    ),
    queryFn: () =>
      fetchMentorDetail(
        getAccessToken,
        activeTab === "goals" ? "goal" : "submission",
        selectedItem!.id
      ),
    enabled: Boolean(user?.id && selectedItem?.id && activeTab === "submissions"),
    staleTime: QUERY_STALE_TIMES.MENTOR_QUEUE,
    refetchOnWindowFocus: false,
  });

  const detailSubmission =
    activeTab === "submissions" && detailQuery.data?.type === "submission"
      ? (detailQuery.data.item as MentorSubmissionDetail)
      : null;

  const headingTitle =
    mode === "approved"
      ? "Approved reviews"
      : mode === "rejected"
        ? "Rejected reviews"
        : "Submission review";
  const headingSubtitle =
    mode === "approved"
      ? "Verified daily submissions and approved personal goals reviewed for your students."
      : mode === "rejected"
        ? "Previously rejected submissions and goals awaiting correction."
        : "Review daily submissions and personal goals assigned to you.";

  const queueLabel =
    mode === "approved"
      ? "Approved"
      : mode === "rejected"
        ? "Rejected"
        : "Pending review";

  const countText =
    activeTab === "submissions"
      ? `${mode === "pending" ? summary?.pendingSubmissionCount ?? items.length : items.length} assigned submissions`
      : `${mode === "pending" ? summary?.pendingGoalCount ?? items.length : items.length} assigned goals`;

  const handleSwitchTab = (nextTab: "submissions" | "goals") => {
    setActiveTab(nextTab);
    setSelectedId(null);
    setMobileDetailOpen(false);
    setRejectOpen(false);
    setRejectReason("");
    setCursorStack([""]);
  };

  const handleSelectRow = (id: string) => {
    setSelectedId(id);
    setRejectOpen(false);
    setRejectReason("");
    setMobileDetailOpen(true);
  };

  const advanceToNext = (currentId: string) => {
    const idx = items.findIndex((i) => i.id === currentId);
    const remaining = items.filter((i) => i.id !== currentId);
    if (remaining.length === 0) {
      setSelectedId(null);
      setMobileDetailOpen(false);
      return;
    }
    const nextItem = remaining[Math.min(idx, remaining.length - 1)] ?? remaining[0];
    setSelectedId(nextItem?.id ?? null);
  };

  const invalidateAfterReview = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.mentor.summary(user?.id) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.mentor.all(user?.id) }),
    ]);
  };

  const handleDecision = async (decision: "approve" | "reject") => {
    if (!selectedItem) return;
    if (decision === "reject" && rejectReason.trim().length < 5) {
      toast.error("Please enter a rejection reason (at least 5 characters).");
      return;
    }

    setSubmittingReview(true);
    try {
      if (activeTab === "submissions") {
        await submitSubmissionReview(getAccessToken, {
          submissionId: selectedItem.id,
          decision: decision === "approve" ? "verified" : "rejected",
          remarks: decision === "reject" ? rejectReason.trim() : "",
          rejectionReason: decision === "reject" ? rejectReason.trim() : "",
          version: selectedItem.version,
        });
      } else {
        await submitGoalReview(getAccessToken, {
          goalId: selectedItem.id,
          decision: decision === "approve" ? "approved" : "rejected",
          remarks: decision === "reject" ? rejectReason.trim() : "",
          version: selectedItem.version,
        });
      }

      toast.success(
        decision === "approve"
          ? `${activeTab === "goals" ? "Personal goal" : "Submission"} approved.`
          : `${activeTab === "goals" ? "Personal goal" : "Submission"} rejected.`
      );
      setRejectOpen(false);
      setRejectReason("");
      advanceToNext(selectedItem.id);
      await invalidateAfterReview();
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 409) {
        toast.info(
          "This submission has already been reviewed. The latest review status has been loaded."
        );
        await invalidateAfterReview();
      } else {
        toast.error(err instanceof Error ? err.message : "Could not complete review.");
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleSkip = () => {
    if (!selectedItem) return;
    setSkippedIds((prev) => new Set(prev).add(selectedItem.id));
    const idx = items.findIndex((i) => i.id === selectedItem.id);
    const next = items[idx + 1] ?? items[0];
    if (next && next.id !== selectedItem.id) {
      setSelectedId(next.id);
    }
    setRejectOpen(false);
    setRejectReason("");
  };

  const pageStart = (cursorStack.length - 1) * PAGE_SIZE + (items.length > 0 ? 1 : 0);
  const pageEnd = (cursorStack.length - 1) * PAGE_SIZE + items.length;
  const badgeFor = (status: string) =>
    STATUS_BADGE_MAP[status] ?? {
      label: status.replace("_", " "),
      className: "border-[#E4E2E9] bg-[#F7F7FA] text-[#62616B]",
    };

  return (
    <div className="space-y-4">
      {/* Page Title */}
      <div>
        <h1 className="font-heading text-[26px] leading-[32px] font-bold tracking-[-0.03em] text-[#171421] sm:text-[28px] sm:leading-[34px]">
          {headingTitle}
        </h1>
        <p className="mt-1 text-[13.5px] leading-[19px] text-[#62616B]">{headingSubtitle}</p>
      </div>

      {/* Segmented Switch: Daily submissions | Personal goals */}
      <div
        role="tablist"
        aria-label="Review queue type"
        className="inline-flex rounded-[12px] border border-[#E4E2E9] bg-white p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "submissions"}
          onClick={() => handleSwitchTab("submissions")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-[9px] px-4 py-2 text-[13.5px] font-semibold transition-colors sm:px-6 ${
            activeTab === "submissions"
              ? "bg-[#F0E8FC] text-[#7028D9]"
              : "text-[#62616B] hover:text-[#171421]"
          }`}
        >
          <span>Daily submissions</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "goals"}
          onClick={() => handleSwitchTab("goals")}
          className={`inline-flex cursor-pointer items-center gap-2 rounded-[9px] px-4 py-2 text-[13.5px] font-semibold transition-colors sm:px-6 ${
            activeTab === "goals"
              ? "bg-[#F0E8FC] text-[#7028D9]"
              : "text-[#62616B] hover:text-[#171421]"
          }`}
        >
          <span>Personal goals</span>
          {mode === "pending" && (summary?.pendingGoalCount ?? 0) > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#ECEAF1] px-1.5 text-[11px] font-bold text-[#171421] tabular-nums">
              {summary?.pendingGoalCount}
            </span>
          )}
        </button>
      </div>

      {/* Split-Pane Review Workspace */}
      {queueQuery.isError ? (
        <StatePanel
          variant="error"
          title="Unable to load your assigned review queue"
          description={
            queueQuery.error instanceof Error
              ? queueQuery.error.message
              : "Please check your connection and try again."
          }
          onRetry={() => void queueQuery.refetch()}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(310px,38%)_1fr]">
          {/* LEFT PANE: Searchable Review Queue */}
          <section
            aria-label="Review queue list"
            className={`flex flex-col overflow-hidden rounded-[14px] border border-[#E4E2E9] bg-white lg:max-h-[calc(100dvh-235px)] ${
              mobileDetailOpen ? "hidden lg:flex" : "flex"
            }`}
          >
            <div className="border-b border-[#E4E2E9] p-4 sm:p-5">
              <h2 className="font-heading text-[18px] leading-[24px] font-bold text-[#171421]">
                {queueLabel}
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#62616B] tabular-nums">{countText}</p>

              <div className="mt-3.5 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[160px] flex-1">
                  <Search
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#62616B]"
                  />
                  <input
                    type="search"
                    value={searchInput}
                    onChange={(e) => {
                      setSearchInput(e.target.value);
                      setCursorStack([""]);
                    }}
                    placeholder="Search student or µ-ID"
                    className="h-9 w-full rounded-[9px] border border-[#E4E2E9] bg-white pr-3 pl-9 text-[13px] text-[#171421] placeholder:text-[#898394] focus:border-[#7028D9] focus:outline-none focus:ring-2 focus:ring-[#7028D9]/15"
                  />
                </div>

                <select
                  aria-label="Sort queue"
                  value={sortOrder}
                  onChange={(e) => {
                    setSortOrder(e.target.value === "newest" ? "newest" : "oldest");
                    setCursorStack([""]);
                  }}
                  className="h-9 rounded-[9px] border border-[#E4E2E9] bg-white px-2.5 text-[12.5px] font-medium text-[#171421] focus:border-[#7028D9] focus:outline-none"
                >
                  <option value="oldest">Oldest first</option>
                  <option value="newest">Newest first</option>
                </select>

                {activeTab === "submissions" && (
                  <select
                    aria-label="Filter by challenge day"
                    value={dayFilter}
                    onChange={(e) => {
                      setDayFilter(e.target.value);
                      setCursorStack([""]);
                    }}
                    className="h-9 rounded-[9px] border border-[#E4E2E9] bg-white px-2.5 text-[12.5px] font-medium text-[#171421] focus:border-[#7028D9] focus:outline-none"
                  >
                    <option value="">All days</option>
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((day) => (
                      <option key={day} value={String(day)}>
                        Day {day}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="ument-thin-scroll flex-1 overflow-y-auto divide-y divide-[#ECEAF1]">
              {queueQuery.isLoading ? (
                <div className="space-y-2 p-4">
                  <Skeleton className="h-16 w-full rounded-[10px]" />
                  <Skeleton className="h-16 w-full rounded-[10px]" />
                  <Skeleton className="h-16 w-full rounded-[10px]" />
                </div>
              ) : items.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <p className="font-heading text-[15px] font-semibold text-[#171421]">
                    Queue is clear
                  </p>
                  <p className="mt-1 text-[12.5px] text-[#62616B]">
                    {mode === "pending"
                      ? `No assigned ${activeTab === "goals" ? "personal goals" : "daily submissions"} are waiting for review.`
                      : `No ${mode} ${activeTab === "goals" ? "personal goals" : "submissions"} found.`}
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const isSelected = selectedItem?.id === item.id;
                  const badge = badgeFor(item.status);
                  const subtitle =
                    item.type === "submission"
                      ? `Day ${item.dayNumber}`
                      : item.category || "Personal goal";
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectRow(item.id)}
                      className={`flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                        isSelected
                          ? "border-l-[3px] border-l-[#7028D9] bg-[#F0E8FC]/85"
                          : "border-l-[3px] border-l-transparent bg-white hover:bg-[#F7F7FA]"
                      }`}
                    >
                      <Avatar className="h-9 w-9 shrink-0">
                        <AvatarFallback className="bg-[#ECEAF1] text-xs font-semibold text-[#171421]">
                          {getInitials(item.studentName)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-semibold text-[#171421]">
                          {item.studentName}
                        </p>
                        <p className="truncate text-[12px] text-[#62616B]">{subtitle}</p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-2.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                        <span className="text-[11.5px] text-[#62616B] tabular-nums whitespace-nowrap">
                          {formatIstShortTime(item.timestamp)}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Pagination Footer */}
            <div className="flex items-center justify-between border-t border-[#E4E2E9] bg-white px-4 py-2.5 text-[12px] text-[#62616B]">
              <span className="tabular-nums">
                {items.length > 0 ? `Showing ${pageStart}–${pageEnd}` : "0 results"}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Previous page"
                  disabled={cursorStack.length <= 1}
                  onClick={() => setCursorStack((prev) => prev.slice(0, -1))}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E2E9] text-[#171421] hover:bg-[#F7F7FA] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  aria-label="Next page"
                  disabled={!queueQuery.data?.hasMore || !queueQuery.data?.nextCursor}
                  onClick={() => {
                    if (queueQuery.data?.nextCursor) {
                      setCursorStack((prev) => [...prev, queueQuery.data!.nextCursor!]);
                    }
                  }}
                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E4E2E9] text-[#171421] hover:bg-[#F7F7FA] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>

          {/* RIGHT PANE: Selected Submission or Personal Goal Detail */}
          <section
            aria-label="Selected review details"
            className={`flex flex-col overflow-hidden rounded-[14px] border border-[#E4E2E9] bg-white lg:max-h-[calc(100dvh-235px)] ${
              mobileDetailOpen ? "flex" : "hidden lg:flex"
            }`}
          >
            {!selectedItem ? (
              <div className="flex min-h-[360px] flex-1 items-center justify-center px-6 text-center text-sm text-[#62616B]">
                Select a submission or personal goal from the queue to review.
              </div>
            ) : (
              <>
                <div className="ument-thin-scroll flex-1 overflow-y-auto p-5 sm:p-6">
                  {/* Mobile Back Button */}
                  <button
                    type="button"
                    onClick={() => setMobileDetailOpen(false)}
                    className="mb-3 inline-flex cursor-pointer items-center gap-1.5 text-[13px] font-medium text-[#7028D9] lg:hidden"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Back to queue</span>
                  </button>

                  {/* Detail Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E4E2E9] pb-4">
                    <div>
                      <h2 className="font-heading text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-[#171421]">
                        {selectedItem.studentName}
                      </h2>
                      <p className="mt-0.5 text-[13px] text-[#62616B]">
                        {selectedItem.type === "submission"
                          ? `Day ${selectedItem.dayNumber} · Daily submission`
                          : `Personal goal · ${selectedItem.category || "Uncategorized"}`}
                        {selectedItem.studentMuId ? ` · ${selectedItem.studentMuId}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[12px] font-medium ${badgeFor(selectedItem.status).className}`}
                      >
                        {badgeFor(selectedItem.status).label}
                      </span>
                      <span className="text-[12.5px] text-[#62616B] tabular-nums">
                        {formatIstShortTime(selectedItem.timestamp)}
                      </span>
                    </div>
                  </div>

                  {/* Detail Body */}
                  {selectedItem.type === "submission" ? (
                    <div className="divide-y divide-[#ECEAF1] text-[14px]">
                      {detailSubmission?.approvedGoalTitle && (
                        <div className="py-4">
                          <p className="text-[12.5px] font-semibold text-[#171421]">
                            Approved personal goal
                          </p>
                          <p className="mt-1 text-[#3B3448]">{detailSubmission.approvedGoalTitle}</p>
                        </div>
                      )}

                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">Daily activity</p>
                        <p className="mt-1 whitespace-pre-wrap text-[#3B3448]">
                          {selectedItem.activityDescription}
                        </p>
                      </div>

                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">LinkedIn update</p>
                        <a
                          href={selectedItem.linkedinPostUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#7028D9] hover:underline"
                        >
                          <span>View LinkedIn post</span>
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                        {selectedItem.declaredHashtags.length > 0 && (
                          <p className="mt-1 text-[12px] font-mono text-[#62616B]">
                            {selectedItem.declaredHashtags.join(" ")}
                          </p>
                        )}
                      </div>

                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">
                          µLearn task completed
                        </p>
                        <ul className="mt-2 space-y-2">
                          {selectedItem.muLearnTasks.map((t) => (
                            <li
                              key={t.id}
                              className="flex flex-wrap items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-[#171421]">{t.title}</p>
                                {t.taskHashtag && (
                                  <span className="mt-0.5 inline-block rounded bg-[#F0E8FC] px-2 py-0.5 font-mono text-[11.5px] font-medium text-[#7028D9]">
                                    {t.taskHashtag}
                                  </span>
                                )}
                              </div>
                              {t.taskUrl && (
                                <a
                                  href={t.taskUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex shrink-0 items-center gap-1 text-[13px] font-semibold text-[#7028D9] hover:underline"
                                >
                                  <span>View task</span>
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                </a>
                              )}
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">
                          Supporting evidence
                        </p>
                        {detailQuery.isLoading ? (
                          <Skeleton className="mt-2 h-12 w-full rounded-[10px]" />
                        ) : detailSubmission && detailSubmission.attachments.length > 0 ? (
                          <div className="mt-2 space-y-2">
                            {detailSubmission.attachments.map((att) => (
                              <AttachmentPreview
                                key={att.id}
                                item={att}
                                getAccessToken={getAccessToken}
                              />
                            ))}
                          </div>
                        ) : detailSubmission?.additionalEvidenceUrl ? (
                          <a
                            href={detailSubmission.additionalEvidenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-1 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#7028D9] hover:underline break-all"
                          >
                            {detailSubmission.additionalEvidenceUrl}
                            <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        ) : (
                          <p className="mt-1 text-[13px] text-[#62616B]">
                            No optional attachment provided.
                          </p>
                        )}
                      </div>

                      {selectedItem.reviewerRemarks && (
                        <div className="py-4">
                          <p className="text-[12.5px] font-semibold text-[#171421]">
                            Previous feedback
                          </p>
                          <p className="mt-1 rounded-lg border border-[#E4E2E9] bg-[#F7F7FA] p-3 text-[13px] text-[#3B3448]">
                            {selectedItem.reviewerRemarks}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="divide-y divide-[#ECEAF1] text-[14px]">
                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">Personal goal</p>
                        <p className="mt-1 font-heading text-[18px] font-bold text-[#171421]">
                          {selectedItem.title}
                        </p>
                      </div>
                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">Category</p>
                        <p className="mt-1 text-[#3B3448]">{selectedItem.category}</p>
                      </div>
                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">Description</p>
                        <p className="mt-1 whitespace-pre-wrap text-[#3B3448]">
                          {selectedItem.description}
                        </p>
                      </div>
                      <div className="py-4">
                        <p className="text-[12.5px] font-semibold text-[#171421]">
                          Expected outcome
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-[#3B3448]">
                          {selectedItem.expectedOutcome}
                        </p>
                      </div>
                      <div className="py-4 text-[12.5px] text-[#62616B]">
                        Submitted {formatIstFull(selectedItem.timestamp)}
                      </div>
                      {selectedItem.reviewerRemarks && (
                        <div className="py-4">
                          <p className="text-[12.5px] font-semibold text-[#171421]">
                            Previous feedback
                          </p>
                          <p className="mt-1 rounded-lg border border-[#E4E2E9] bg-[#F7F7FA] p-3 text-[13px] text-[#3B3448]">
                            {selectedItem.reviewerRemarks}
                          </p>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Inline Rejection Reason Input */}
                  {rejectOpen && mode === "pending" && (
                    <div className="mt-3 rounded-[12px] border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-2.5">
                      <label
                        htmlFor="mentor-reject-reason"
                        className="block text-[13px] font-semibold text-[#C62828]"
                      >
                        Rejection reason (required)
                      </label>
                      <Textarea
                        id="mentor-reject-reason"
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Explain clearly what is missing or needs correction..."
                        className="min-h-[84px] bg-white"
                      />
                      <div className="flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setRejectOpen(false);
                            setRejectReason("");
                          }}
                          className="cursor-pointer rounded-[9px] border border-[#E4E2E9] bg-white px-3.5 py-2 text-[13px] font-medium text-[#171421] hover:bg-[#F7F7FA]"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={submittingReview || rejectReason.trim().length < 5}
                          onClick={() => void handleDecision("reject")}
                          className="cursor-pointer rounded-[9px] bg-[#C62828] px-4 py-2 text-[13px] font-semibold text-white hover:bg-[#B91C1C] disabled:opacity-50"
                        >
                          {submittingReview ? "Rejecting..." : "Confirm rejection"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Sticky Bottom Review Action Bar */}
                {mode === "pending" ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4E2E9] bg-white px-5 py-3.5 sm:px-6">
                    <button
                      type="button"
                      onClick={handleSkip}
                      disabled={submittingReview}
                      className="cursor-pointer text-[13.5px] font-medium text-[#62616B] transition-colors hover:text-[#171421]"
                    >
                      Skip for now
                    </button>

                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        disabled={submittingReview}
                        onClick={() => setRejectOpen(true)}
                        className="cursor-pointer rounded-[10px] border border-[#C62828]/50 bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#C62828] transition-colors hover:bg-[#FEF2F2] disabled:opacity-50"
                      >
                        Reject
                      </button>

                      <button
                        type="button"
                        disabled={submittingReview}
                        onClick={() => void handleDecision("approve")}
                        className="cursor-pointer rounded-[10px] bg-[#7028D9] px-5 py-2.5 text-[13.5px] font-semibold text-white transition-colors hover:bg-[#5B21B6] disabled:opacity-50"
                      >
                        {submittingReview ? "Approving..." : "Approve & next →"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4E2E9] bg-[#F7F7FA] px-5 py-3 text-[12.5px] text-[#62616B] sm:px-6">
                    <span>
                      Reviewed by{" "}
                      <strong className="capitalize text-[#171421]">
                        {selectedItem.reviewedByRole ?? "reviewer"}
                      </strong>
                    </span>
                    {selectedItem.reviewedAt && (
                      <span className="tabular-nums">{formatIstFull(selectedItem.reviewedAt)}</span>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
