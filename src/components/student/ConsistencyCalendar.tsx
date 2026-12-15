import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DayStatusBadge } from "@/components/shared/StatusBadge";
import { formatIstDateTime } from "@shared/challenge-time";
import type { DayEvaluation } from "@shared/eligibility";
import type { DayCalendarStatus } from "@shared/types/domain";

export interface CalendarSubmissionInfo {
  id: string;
  dayNumber: number;
  activityDescription: string;
  linkedinPostUrl: string;
  declaredHashtags: string[];
  verificationStatus: "pending_review" | "verified" | "rejected";
  reviewerRemarks: string | null;
  submittedAt: string;
  tasks: Array<{ id: string; title: string; taskUrl: string | null }>;
}

const CELL_STYLES: Record<DayCalendarStatus, string> = {
  verified: "border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D] hover:border-[#15803D]",
  pending_review: "border-[#DDD6FE] bg-[#F3EEFC] text-[#6D28D9] hover:border-[#6D28D9]",
  rejected: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:border-[#B91C1C]",
  missed: "border-[#FECACA]/70 bg-[#FEF2F2]/60 text-[#991B1B] hover:border-[#B91C1C]",
  window_open:
    "border-2 border-[#6D28D9] bg-white text-[#6D28D9] shadow-xs hover:bg-[#F9F7FD]",
  window_not_open: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] hover:border-[#B45309]",
  upcoming: "border-[#E7E0F0] bg-[#F9F7FD] text-[#898394] hover:border-[#D3C6E6]",
};

function CellIcon({ status }: { status: DayCalendarStatus }) {
  switch (status) {
    case "verified":
      return <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />;
    case "pending_review":
      return <Clock className="h-3.5 w-3.5" aria-hidden="true" />;
    case "rejected":
      return <XCircle className="h-3.5 w-3.5" aria-hidden="true" />;
    case "missed":
      return <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />;
    case "window_open":
      return <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />;
    default:
      return <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />;
  }
}

export function ConsistencyCalendar({
  days,
  submissionsByDay,
}: {
  days: DayEvaluation[];
  submissionsByDay?: Map<number, CalendarSubmissionInfo>;
}) {
  const [selectedDay, setSelectedDay] = useState<DayEvaluation | null>(null);
  const selectedSub = selectedDay ? submissionsByDay?.get(selectedDay.dayNumber) ?? null : null;

  if (days.length === 0) {
    return (
      <div className="rounded-xl border border-[#E7E0F0] bg-[#F9F7FD] p-6 text-center text-sm text-[#625B70]">
        The 30-day calendar schedule will appear once programme dates are configured by µLearn SBC.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-2 sm:grid-cols-6 md:grid-cols-10">
        {days.map((day) => (
          <button
            key={day.dayNumber}
            type="button"
            onClick={() => setSelectedDay(day)}
            aria-label={`Day ${day.dayNumber}, ${day.activityDate}, status ${day.status.replace("_", " ")}`}
            className={`flex flex-col items-start justify-between rounded-lg border p-2.5 text-left transition-colors cursor-pointer min-h-[68px] ${CELL_STYLES[day.status]}`}
          >
            <div className="flex w-full items-center justify-between gap-1">
              <span className="font-mono text-xs font-bold tabular-nums">D{day.dayNumber}</span>
              <CellIcon status={day.status} />
            </div>
            <div className="mt-1.5 w-full">
              <span className="block truncate text-[10px] font-medium opacity-80">
                {day.activityDate}
              </span>
              <span className="block truncate text-[10px] font-semibold">
                {day.status === "missed"
                  ? "Missed"
                  : day.status === "window_open"
                    ? "Open"
                    : day.status === "verified"
                      ? "Verified"
                      : day.status === "pending_review"
                        ? "Review"
                        : day.status === "rejected"
                          ? "Rejected"
                          : "Upcoming"}
              </span>
            </div>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-[#625B70]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" /> Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#6D28D9]" /> Pending review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full border-2 border-[#6D28D9]" /> Window open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#B91C1C]" /> Rejected / Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#D3C6E6]" /> Upcoming
        </span>
      </div>

      <Dialog open={Boolean(selectedDay)} onOpenChange={(o) => !o && setSelectedDay(null)}>
        <DialogContent>
          {selectedDay && (
            <>
              <DialogHeader>
                <div className="flex items-center justify-between gap-2 pr-6">
                  <DialogTitle>
                    Day {selectedDay.dayNumber} · {selectedDay.activityDate}
                  </DialogTitle>
                  <DayStatusBadge status={selectedDay.status} />
                </div>
              </DialogHeader>

              <div className="space-y-4 text-sm">
                <div className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3 text-xs text-[#625B70]">
                  <p>
                    <strong className="text-[#181322]">Submission opens:</strong>{" "}
                    {formatIstDateTime(selectedDay.submissionOpenAt)}
                  </p>
                  <p className="mt-1">
                    <strong className="text-[#181322]">Submission closes:</strong>{" "}
                    {formatIstDateTime(selectedDay.effectiveCloseAt)}
                  </p>
                </div>

                {selectedSub ? (
                  <div className="space-y-3">
                    <div>
                      <h4 className="font-semibold text-[#181322]">Personal goal activity</h4>
                      <p className="mt-1 whitespace-pre-wrap text-[#625B70]">
                        {selectedSub.activityDescription}
                      </p>
                    </div>
                    <div>
                      <h4 className="font-semibold text-[#181322]">µLearn tasks</h4>
                      <ul className="mt-1 list-disc pl-5 text-[#625B70]">
                        {selectedSub.tasks.map((t) => (
                          <li key={t.id}>{t.title}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-[#181322]">LinkedIn update</h4>
                      <a
                        href={selectedSub.linkedinPostUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-1 inline-flex items-center gap-1 text-[#6D28D9] hover:underline break-all"
                      >
                        {selectedSub.linkedinPostUrl}
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                    {selectedSub.reviewerRemarks && (
                      <div className="rounded-lg border border-[#E7E0F0] bg-[#F9F7FD] p-3">
                        <p className="text-xs font-semibold text-[#181322]">Administrator remarks</p>
                        <p className="mt-1 text-xs text-[#625B70]">{selectedSub.reviewerRemarks}</p>
                      </div>
                    )}
                    <div className="pt-2">
                      <Button asChild size="sm">
                        <Link to={`/student/submissions/${selectedSub.id}`}>
                          View full submission details
                        </Link>
                      </Button>
                    </div>
                  </div>
                ) : selectedDay.status === "window_open" ? (
                  <div className="space-y-3">
                    <p className="text-[#625B70]">
                      The submission window for Day {selectedDay.dayNumber} is currently open.
                    </p>
                    <Button asChild>
                      <Link to="/student/submit">Submit Day {selectedDay.dayNumber} Activity</Link>
                    </Button>
                  </div>
                ) : selectedDay.status === "missed" ? (
                  <p className="text-[#B91C1C]">
                    No submission was received before the window closed. Under strict 30-day
                    consistency rules, this day is recorded as missed.
                  </p>
                ) : (
                  <p className="text-[#625B70]">
                    This challenge day is not yet open for submission.
                  </p>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
