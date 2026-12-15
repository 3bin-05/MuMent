import { describe, expect, it } from "vitest";
import {
  addCalendarDays,
  findActiveSubmissionDay,
  generateChallengeSchedule,
  getCurrentProgrammeDayNumber,
  isWindowClosed,
  isWindowOpen,
  midnightInTimezoneToUtc,
  toIstDateString,
} from "@shared/challenge-time";
import type { ChallengeDaySchedule } from "@shared/types/domain";

describe("challenge-time (Asia/Kolkata IST schedule & boundaries)", () => {
  it("generates 30 challenge days with exact next-day IST boundaries including Day 30 -> Day 31", () => {
    const schedule = generateChallengeSchedule("2026-12-01", 30, "Asia/Kolkata");
    expect(schedule).toHaveLength(30);

    const day1 = schedule[0]!;
    expect(day1.dayNumber).toBe(1);
    expect(day1.activityDate).toBe("2026-12-01");
    // 2026-12-02 00:00:00 IST == 2026-12-01T18:30:00.000Z
    expect(day1.submissionOpenAt).toBe("2026-12-01T18:30:00.000Z");
    // 2026-12-03 00:00:00 IST == 2026-12-02T18:30:00.000Z
    expect(day1.submissionCloseAt).toBe("2026-12-02T18:30:00.000Z");

    const day30 = schedule[29]!;
    expect(day30.dayNumber).toBe(30);
    expect(day30.activityDate).toBe("2026-12-30");
    // Opens Day 31 (2026-12-31 00:00 IST) -> 2026-12-30T18:30:00.000Z
    expect(day30.submissionOpenAt).toBe("2026-12-30T18:30:00.000Z");
    // Closes Day 32 (2027-01-01 00:00 IST) -> 2026-12-31T18:30:00.000Z
    expect(day30.submissionCloseAt).toBe("2026-12-31T18:30:00.000Z");
  });

  it("treats opening timestamp as inclusive and closing timestamp as exclusive", () => {
    const day1: ChallengeDaySchedule = {
      id: "d1",
      challengeId: "c1",
      dayNumber: 1,
      activityDate: "2026-12-01",
      submissionOpenAt: "2026-12-01T18:30:00.000Z", // Dec 2 00:00:00.000 IST
      submissionCloseAt: "2026-12-02T18:30:00.000Z", // Dec 3 00:00:00.000 IST
      effectiveCloseAt: "2026-12-02T18:30:00.000Z",
    };

    const beforeOpen = Date.parse("2026-12-01T18:29:59.999Z");
    const exactOpen = Date.parse("2026-12-01T18:30:00.000Z");
    const lastMs = Date.parse("2026-12-02T18:29:59.999Z");
    const exactClose = Date.parse("2026-12-02T18:30:00.000Z");

    expect(isWindowOpen(day1, beforeOpen)).toBe(false);
    expect(isWindowOpen(day1, exactOpen)).toBe(true);
    expect(isWindowOpen(day1, lastMs)).toBe(true);
    expect(isWindowOpen(day1, exactClose)).toBe(false);
    expect(isWindowClosed(day1, lastMs)).toBe(false);
    expect(isWindowClosed(day1, exactClose)).toBe(true);
  });

  it("transitions cleanly at midnight IST from Day 1 window to Day 2 window", () => {
    const raw = generateChallengeSchedule("2026-12-01", 30, "Asia/Kolkata");
    const schedule: ChallengeDaySchedule[] = raw.map((d) => ({
      ...d,
      id: `d-${d.dayNumber}`,
      challengeId: "c1",
      effectiveCloseAt: d.submissionCloseAt,
    }));

    const atDec3MidnightIst = midnightInTimezoneToUtc("2026-12-03", "Asia/Kolkata").getTime();
    const active = findActiveSubmissionDay(schedule, atDec3MidnightIst);
    expect(active?.dayNumber).toBe(2);

    // Day 30 remains active on Day 31
    const atDec31NoonIst = midnightInTimezoneToUtc("2026-12-31", "Asia/Kolkata").getTime() + 12 * 3600_000;
    const activeDay30 = findActiveSubmissionDay(schedule, atDec31NoonIst);
    expect(activeDay30?.dayNumber).toBe(30);
  });

  it("computes IST dates and current programme day accurately", () => {
    const utcBeforeMidnightIst = new Date("2026-12-01T18:29:59.000Z");
    const utcAfterMidnightIst = new Date("2026-12-01T18:30:00.000Z");
    expect(toIstDateString(utcBeforeMidnightIst)).toBe("2026-12-01");
    expect(toIstDateString(utcAfterMidnightIst)).toBe("2026-12-02");
    expect(addCalendarDays("2026-12-30", 2)).toBe("2027-01-01");

    expect(
      getCurrentProgrammeDayNumber("2026-12-01", 30, Date.parse("2026-12-01T18:30:00.000Z"))
    ).toBe(2);
    expect(
      getCurrentProgrammeDayNumber("2026-12-05", 30, Date.parse("2026-12-01T18:30:00.000Z"))
    ).toBe(0);
  });
});
