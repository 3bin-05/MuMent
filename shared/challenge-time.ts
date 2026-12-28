import { addDays, format } from "date-fns";
import { fromZonedTime, toZonedTime } from "date-fns-tz";
import { DEFAULT_TIMEZONE } from "@shared/constants/programme";
import type { ChallengeDaySchedule } from "@shared/types/domain";

/**
 * Formats a UTC Date into an IST YYYY-MM-DD calendar date string.
 */
export function toIstDateString(date: Date, timeZone = DEFAULT_TIMEZONE): string {
  const zoned = toZonedTime(date, timeZone);
  return format(zoned, "yyyy-MM-dd");
}

/**
 * Formats a UTC ISO timestamp for human display in Asia/Kolkata.
 */
export function formatIstDateTime(isoTimestamp: string, timeZone = DEFAULT_TIMEZONE): string {
  const zoned = toZonedTime(new Date(isoTimestamp), timeZone);
  return `${format(zoned, "dd MMM yyyy, hh:mm a")} IST`;
}

/**
 * Computes the UTC instant corresponding to 00:00:00.000 in the target timezone for YYYY-MM-DD.
 */
export function midnightInTimezoneToUtc(dateStr: string, timeZone = DEFAULT_TIMEZONE): Date {
  return fromZonedTime(`${dateStr}T00:00:00.000`, timeZone);
}

/**
 * Adds calendar days to a YYYY-MM-DD date string safely without DST/UTC shift bugs.
 */
export function addCalendarDays(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) {
    throw new Error(`Invalid YYYY-MM-DD date string: ${dateStr}`);
  }
  const base = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const next = addDays(base, days);
  return next.toISOString().slice(0, 10);
}

export interface GeneratedChallengeDay {
  dayNumber: number;
  activityDate: string;
  submissionOpenAt: string;
  submissionCloseAt: string;
}

/**
 * Generates the authoritative next-day submission schedule for a challenge.
 *
 * Rules:
 * - Day k activity happens on `activityDate = activityStartDate + (k - 1)` in IST.
 * - Day k submission opens at `(activityDate + 1) 00:00:00.000 IST` (inclusive).
 * - Day k submission closes at `(activityDate + 2) 00:00:00.000 IST` (exclusive).
 * - Therefore Day 30 activity is submittable throughout Day 31 until Day 32 00:00:00 IST.
 */
export function generateChallengeSchedule(
  activityStartDate: string,
  durationDays = 30,
  timeZone = DEFAULT_TIMEZONE
): GeneratedChallengeDay[] {
  const days: GeneratedChallengeDay[] = [];
  for (let dayNumber = 1; dayNumber <= durationDays; dayNumber++) {
    const activityDate = addCalendarDays(activityStartDate, dayNumber - 1);
    const openDate = addCalendarDays(activityDate, 1);
    const closeDate = addCalendarDays(activityDate, 2);

    const openUtc = midnightInTimezoneToUtc(openDate, timeZone).toISOString();
    const closeUtc = midnightInTimezoneToUtc(closeDate, timeZone).toISOString();

    days.push({
      dayNumber,
      activityDate,
      submissionOpenAt: openUtc,
      submissionCloseAt: closeUtc,
    });
  }
  return days;
}

/**
 * Checks whether a submission window is currently open at `nowMs`.
 * Opening timestamp is inclusive; closing timestamp is exclusive.
 */
export function isWindowOpen(
  day: Pick<ChallengeDaySchedule, "submissionOpenAt" | "effectiveCloseAt">,
  nowMs: number
): boolean {
  const openMs = Date.parse(day.submissionOpenAt);
  const closeMs = Date.parse(day.effectiveCloseAt);
  return nowMs >= openMs && nowMs < closeMs;
}

/**
 * Checks whether a submission window has strictly closed at `nowMs`.
 */
export function isWindowClosed(
  day: Pick<ChallengeDaySchedule, "effectiveCloseAt">,
  nowMs: number
): boolean {
  return nowMs >= Date.parse(day.effectiveCloseAt);
}

/**
 * Resolves the currently submittable challenge day at `nowMs`, if any.
 */
export function findActiveSubmissionDay(
  schedule: ChallengeDaySchedule[],
  nowMs: number
): ChallengeDaySchedule | null {
  return schedule.find((day) => isWindowOpen(day, nowMs)) ?? null;
}

/**
 * Computes the current programme activity day (1..durationDays) in IST, or 0 if not started,
 * or `durationDays + 1` if after Day N's activity date.
 */
export function getCurrentProgrammeDayNumber(
  activityStartDate: string | null,
  durationDays: number,
  nowMs: number,
  timeZone = DEFAULT_TIMEZONE
): number {
  if (!activityStartDate) return 0;
  const todayIst = toIstDateString(new Date(nowMs), timeZone);
  if (todayIst < activityStartDate) return 0;

  const startMidnight = midnightInTimezoneToUtc(activityStartDate, timeZone).getTime();
  const todayMidnight = midnightInTimezoneToUtc(todayIst, timeZone).getTime();
  const diffDays = Math.round((todayMidnight - startMidnight) / (24 * 60 * 60 * 1000)) + 1;
  if (diffDays > durationDays) return durationDays + 1;
  return diffDays;
}
