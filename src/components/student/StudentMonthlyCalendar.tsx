import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { DayStatusBadge } from "@/components/shared/StatusBadge";
import type { CalendarSubmissionInfo } from "@/components/student/ConsistencyCalendar";
import { formatIstDateTime, toIstDateString } from "@shared/challenge-time";
import type { DayEvaluation } from "@shared/eligibility";
import type { DayCalendarStatus } from "@shared/types/domain";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;
const MONTH_NAMES_FULL = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

interface CalendarGridCell {
  dateStr: string;
  dayOfMonth: number;
  monthIndex: number;
  inCurrentMonth: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatDateKey(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarGridCell[] {
  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const prevMonthDate = new Date(Date.UTC(year, monthIndex, 0));
  const prevYear = prevMonthDate.getUTCFullYear();
  const prevMonthIndex = prevMonthDate.getUTCMonth();
  const daysInPrevMonth = prevMonthDate.getUTCDate();

  const nextMonthDate = new Date(Date.UTC(year, monthIndex + 1, 1));
  const nextYear = nextMonthDate.getUTCFullYear();
  const nextMonthIndex = nextMonthDate.getUTCMonth();

  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;
  const cells: CalendarGridCell[] = [];

  for (let idx = 0; idx < totalCells; idx++) {
    if (idx < firstWeekday) {
      const day = daysInPrevMonth - firstWeekday + idx + 1;
      cells.push({
        dateStr: formatDateKey(prevYear, prevMonthIndex, day),
        dayOfMonth: day,
        monthIndex: prevMonthIndex,
        inCurrentMonth: false,
      });
    } else if (idx < firstWeekday + daysInMonth) {
      const day = idx - firstWeekday + 1;
      cells.push({
        dateStr: formatDateKey(year, monthIndex, day),
        dayOfMonth: day,
        monthIndex,
        inCurrentMonth: true,
      });
    } else {
      const day = idx - (firstWeekday + daysInMonth) + 1;
      cells.push({
        dateStr: formatDateKey(nextYear, nextMonthIndex, day),
        dayOfMonth: day,
        monthIndex: nextMonthIndex,
        inCurrentMonth: false,
      });
    }
  }

  return cells;
}

const DAY_PILL_STYLES: Record<DayCalendarStatus, string> = {
  verified: "bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]",
  pending_review: "bg-[#F3EEFC] text-[#6D28D9] border-[#DDD6FE]",
  rejected: "bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]",
  missed: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
  window_open: "bg-[#6D28D9] text-white border-[#6D28D9]",
  window_not_open: "bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]",
  upcoming: "bg-[#F5F2FB] text-[#625B70] border-[#E7E0F0]",
};

function getDayShortStatus(status: DayCalendarStatus): string {
  switch (status) {
    case "verified":
      return "Verified";
    case "pending_review":
      return "Review";
    case "rejected":
      return "Rejected";
    case "missed":
      return "Missed";
    case "window_open":
      return "Open";
    default:
      return "Scheduled";
  }
}

export function StudentMonthlyCalendar({
  days,
  submissionsByDay,
  statusLabel,
}: {
  days: DayEvaluation[];
  submissionsByDay: Map<number, CalendarSubmissionInfo>;
  statusLabel: string;
}) {
  const todayIst = toIstDateString(new Date());
  const [todayYear, todayMonth] = todayIst.split("-").map(Number);
  const defaultYear = todayYear || 2026;
  const defaultMonthIndex = (todayMonth ? todayMonth - 1 : 0) % 12;

  const [viewYear, setViewYear] = useState<number>(defaultYear);
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(defaultMonthIndex);
  const [selectedDay, setSelectedDay] = useState<DayEvaluation | null>(null);

  const daysByDate = useMemo(() => {
    const map = new Map<string, DayEvaluation>();
    for (const d of days) {
      map.set(d.activityDate, d);
    }
    return map;
  }, [days]);

  const gridCells = useMemo(
    () => buildMonthGrid(viewYear, viewMonthIndex),
    [viewYear, viewMonthIndex],
  );

  const selectedSub = selectedDay ? submissionsByDay.get(selectedDay.dayNumber) ?? null : null;

  const shiftMonth = (delta: number) => {
    const shifted = new Date(Date.UTC(viewYear, viewMonthIndex + delta, 1));
    setViewYear(shifted.getUTCFullYear());
    setViewMonthIndex(shifted.getUTCMonth());
  };

  const resetToToday = () => {
    setViewYear(defaultYear);
    setViewMonthIndex(defaultMonthIndex);
  };

  return (
    <section
      aria-label="30-day progress calendar"
      className="rounded-[14px] border border-[#E7E0F0] bg-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-heading text-[16px] leading-[22px] font-bold tracking-[-0.015em] text-[#110D1B]">
            30-day progress calendar
          </h2>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <span className="min-w-[116px] text-center text-[13.5px] font-bold text-[#110D1B]">
              {MONTH_NAMES_FULL[viewMonthIndex]} {viewYear}
            </span>

            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={resetToToday}
              className="ml-1 inline-flex h-7 cursor-pointer items-center justify-center rounded-md border border-[#E7E0F0] bg-white px-2.5 text-[12px] font-medium text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
            >
              Today
            </button>
          </div>
        </div>

        <div className="inline-flex items-center gap-2 rounded-md text-[12px] font-medium text-[#625B70]">
          <span
            aria-hidden="true"
            className="inline-block h-3.5 w-3.5 rounded-[4px] border border-[#D3C6E6] bg-white"
          />
          <span>{statusLabel}</span>
        </div>
      </div>

      {/* Month Table Grid (Sun - Sat) */}
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[540px] overflow-hidden rounded-[10px] border border-[#E7E0F0]">
          <div className="grid grid-cols-7 border-b border-[#E7E0F0] bg-white">
            {WEEKDAYS.map((dayName, idx) => (
              <div
                key={dayName}
                className={`py-2 text-center text-[11.5px] font-semibold text-[#181322] ${
                  idx < 6 ? "border-r border-[#F0ECF7]" : ""
                }`}
              >
                {dayName}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {gridCells.map((cell, idx) => {
              const isToday = cell.dateStr === todayIst;
              const challengeDay = daysByDate.get(cell.dateStr);
              const isLastRow = idx >= gridCells.length - 7;
              const isLastCol = idx % 7 === 6;

              const dateLabel = cell.inCurrentMonth
                ? String(cell.dayOfMonth)
                : `${MONTH_NAMES_SHORT[cell.monthIndex]} ${cell.dayOfMonth}`;

              const cellContent = (
                <>
                  <div className="flex w-full items-start justify-end">
                    <span
                      className={
                        isToday
                          ? "inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#E6D9FC] text-[11.5px] font-bold text-[#5B21B6] tabular-nums"
                          : `px-1 text-[11.5px] tabular-nums ${
                              cell.inCurrentMonth
                                ? "font-medium text-[#181322]"
                                : "font-normal text-[#9CA3AF]"
                            }`
                      }
                    >
                      {dateLabel}
                    </span>
                  </div>

                  {challengeDay && (
                    <span
                      className={`mt-auto inline-flex items-center gap-1 self-start rounded border px-1.5 py-0.5 text-[10px] font-semibold ${DAY_PILL_STYLES[challengeDay.status]}`}
                    >
                      <span className="font-mono">D{challengeDay.dayNumber}</span>
                      <span className="hidden sm:inline">
                        · {getDayShortStatus(challengeDay.status)}
                      </span>
                    </span>
                  )}
                </>
              );

              const baseCellClass = `flex min-h-[56px] sm:min-h-[60px] flex-col justify-between bg-white p-1.5 sm:p-2 ${
                !isLastCol ? "border-r border-[#F0ECF7]" : ""
              } ${!isLastRow ? "border-b border-[#F0ECF7]" : ""}`;

              if (challengeDay) {
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDay(challengeDay)}
                    aria-label={`Day ${challengeDay.dayNumber}, ${challengeDay.activityDate}, status ${challengeDay.status.replace("_", " ")}`}
                    className={`${baseCellClass} cursor-pointer text-left transition-colors hover:bg-[#FAF8FE]`}
                  >
                    {cellContent}
                  </button>
                );
              }

              return (
                <div key={cell.dateStr} className={baseCellClass}>
                  {cellContent}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive Day Details Modal */}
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
                        className="mt-1 inline-flex items-center gap-1 break-all text-[#6D28D9] hover:underline"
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
    </section>
  );
}
