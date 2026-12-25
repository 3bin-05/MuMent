import { useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { formatInTimeZone } from "date-fns-tz";
import { DEFAULT_TIMEZONE } from "@shared/constants/programme";
import { toIstDateString } from "@shared/challenge-time";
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

interface GridCell {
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

function buildMonthGrid(year: number, monthIndex: number): GridCell[] {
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
  const cells: GridCell[] = [];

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

export function DayStatusDot({
  status,
  className = "",
}: {
  status: DayCalendarStatus;
  className?: string;
}) {
  if (status === "window_open") {
    return (
      <span
        aria-hidden="true"
        className={`inline-block h-2 w-2 shrink-0 rounded-full border-[1.75px] border-[#6D28D9] bg-white ${className}`}
      />
    );
  }
  const colorClass =
    status === "verified"
      ? "bg-[#15803D]"
      : status === "pending_review"
        ? "bg-[#6D28D9]"
        : status === "rejected" || status === "missed"
          ? "bg-[#B91C1C]"
          : "bg-[#C4B5FD]";

  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${colorClass} ${className}`}
    />
  );
}

export function formatIstShortDateRange(
  startDateStr: string,
  endDateStr: string,
  timeZone = DEFAULT_TIMEZONE,
): string {
  const start = new Date(`${startDateStr}T12:00:00Z`);
  const end = new Date(`${endDateStr}T12:00:00Z`);
  return `${formatInTimeZone(start, timeZone, "d MMM yyyy")} – ${formatInTimeZone(end, timeZone, "d MMM yyyy")}`;
}

export function MonthlyConsistencyGrid({
  days,
  selectedDayNumber,
  onSelectDay,
  splitHeaderControls = false,
  compact = false,
}: {
  days: DayEvaluation[];
  selectedDayNumber?: number | null;
  onSelectDay: (day: DayEvaluation) => void;
  splitHeaderControls?: boolean;
  compact?: boolean;
}) {
  const todayIst = toIstDateString(new Date());
  const [todayYear, todayMonth] = todayIst.split("-").map(Number);
  const currentMonthYear = todayYear || 2026;
  const currentMonthIdx = (todayMonth ? todayMonth - 1 : 0) % 12;

  const anchorDate = useMemo(() => {
    const selected = days.find((d) => d.dayNumber === selectedDayNumber);
    if (selected?.activityDate) return selected.activityDate;
    const openDay = days.find((d) => d.status === "window_open");
    if (openDay?.activityDate) return openDay.activityDate;
    const todayMatch = days.find((d) => d.activityDate === todayIst);
    if (todayMatch?.activityDate) return todayMatch.activityDate;
    return days[0]?.activityDate ?? todayIst;
  }, [days, selectedDayNumber, todayIst]);

  const [anchorY, anchorM] = anchorDate.split("-").map(Number);
  const [viewYear, setViewYear] = useState<number>(anchorY || currentMonthYear);
  const [viewMonthIndex, setViewMonthIndex] = useState<number>(
    ((anchorM ? anchorM - 1 : currentMonthIdx) + 12) % 12,
  );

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

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(viewYear, viewMonthIndex + delta, 1));
    setViewYear(next.getUTCFullYear());
    setViewMonthIndex(next.getUTCMonth());
  };

  const jumpToday = () => {
    setViewYear(currentMonthYear);
    setViewMonthIndex(currentMonthIdx);
    const match = daysByDate.get(todayIst);
    if (match) {
      onSelectDay(match);
    }
  };

  return (
    <div>
      {/* Month Controls */}
      {splitHeaderControls ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <span className="inline-flex items-center gap-1 font-heading text-[16px] font-bold text-[#110D1B]">
              <span>
                {MONTH_NAMES_FULL[viewMonthIndex]} {viewYear}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-[#625B70]" aria-hidden="true" />
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={jumpToday}
              className="inline-flex h-8 cursor-pointer items-center justify-center rounded-lg border border-[#E7E0F0] bg-white px-3 text-[12.5px] font-medium text-[#181322] transition-colors hover:bg-[#F9F7FD]"
            >
              Today
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-label="Previous month"
            onClick={() => shiftMonth(-1)}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-[#E7E0F0] bg-white text-[#4A4358] transition-colors hover:bg-[#F9F7FD] hover:text-[#110D1B]"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <span className="min-w-[116px] text-center font-heading text-[14px] font-bold text-[#110D1B]">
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
            onClick={jumpToday}
            className="ml-1 inline-flex h-7 cursor-pointer items-center justify-center rounded-md border border-[#E7E0F0] bg-white px-2.5 text-[12px] font-medium text-[#181322] transition-colors hover:bg-[#F9F7FD]"
          >
            Today
          </button>
        </div>
      )}

      {/* Calendar Table Grid */}
      <div className="mt-4 overflow-x-auto">
        <div className="min-w-[460px] overflow-hidden rounded-[10px] border border-[#E7E0F0]">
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
              const challengeDay = daysByDate.get(cell.dateStr);
              const isSelected = Boolean(
                challengeDay && selectedDayNumber === challengeDay.dayNumber,
              );
              const isToday = cell.dateStr === todayIst;
              const isLastRow = idx >= gridCells.length - 7;
              const isLastCol = idx % 7 === 6;

              const dateLabel = cell.inCurrentMonth
                ? String(cell.dayOfMonth)
                : `${MONTH_NAMES_SHORT[cell.monthIndex]} ${cell.dayOfMonth}`;

              const cellHeightClass = compact
                ? "min-h-[54px] p-1.5 sm:min-h-[58px] sm:p-2"
                : "min-h-[62px] p-2 sm:min-h-[68px]";

              const cellBorderClass = `${!isLastCol ? "border-r border-[#F0ECF7]" : ""} ${
                !isLastRow ? "border-b border-[#F0ECF7]" : ""
              }`;

              const inner = (
                <>
                  <div className="flex w-full items-start justify-end">
                    <span
                      className={`tabular-nums text-[11.5px] ${
                        isSelected || isToday
                          ? "font-bold text-[#6D28D9]"
                          : cell.inCurrentMonth
                            ? "font-medium text-[#181322]"
                            : "font-normal text-[#9CA3AF]"
                      }`}
                    >
                      {dateLabel}
                    </span>
                  </div>

                  {challengeDay && (
                    <span className="mt-auto inline-flex items-center gap-1.5 text-[11px] font-medium text-[#4A4358]">
                      <DayStatusDot status={challengeDay.status} />
                      <span className={isSelected ? "font-semibold text-[#5B21B6]" : ""}>
                        Day {challengeDay.dayNumber}
                      </span>
                    </span>
                  )}
                </>
              );

              if (challengeDay) {
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => onSelectDay(challengeDay)}
                    aria-pressed={isSelected}
                    aria-label={`Day ${challengeDay.dayNumber}, ${challengeDay.activityDate}, status ${challengeDay.status.replace("_", " ")}`}
                    className={`flex ${cellHeightClass} ${cellBorderClass} cursor-pointer flex-col justify-between text-left transition-colors ${
                      isSelected
                        ? "bg-[#F2ECFD] ring-1 ring-inset ring-[#8B5CF6]"
                        : "bg-white hover:bg-[#FAF8FE]"
                    }`}
                  >
                    {inner}
                  </button>
                );
              }

              return (
                <div
                  key={cell.dateStr}
                  className={`flex ${cellHeightClass} ${cellBorderClass} flex-col justify-between bg-white`}
                >
                  {inner}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Status Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-[#4A4358]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Verified
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#6D28D9]" /> Pending review
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border-[1.75px] border-[#6D28D9] bg-white" />{" "}
          Window open
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#B91C1C]" /> Rejected / Missed
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#C4B5FD]" /> Upcoming
        </span>
      </div>
    </div>
  );
}
