import { describe, expect, it } from "vitest";
import { generateChallengeSchedule, midnightInTimezoneToUtc } from "@shared/challenge-time";
import { evaluateParticipantConsistency } from "@shared/eligibility";
import type { ChallengeDaySchedule } from "@shared/types/domain";

function buildSchedule(start = "2026-12-01"): ChallengeDaySchedule[] {
  return generateChallengeSchedule(start, 30, "Asia/Kolkata").map((d) => ({
    ...d,
    id: `day-${d.dayNumber}`,
    challengeId: "audere-26",
    effectiveCloseAt: d.submissionCloseAt,
  }));
}

describe("evaluateParticipantConsistency & strict eligibility", () => {
  it("marks participant eligible when all 30 days are submitted and verified", () => {
    const schedule = buildSchedule();
    const submissions = schedule.map((d) => ({
      challengeDayId: d.id,
      dayNumber: d.dayNumber,
      verificationStatus: "verified" as const,
      taskCount: 1,
    }));

    const res = evaluateParticipantConsistency({
      schedule,
      submissions,
      goalStatus: "approved",
      nowMs: midnightInTimezoneToUtc("2027-01-02", "Asia/Kolkata").getTime(),
    });

    expect(res.eligibilityStatus).toBe("eligible");
    expect(res.currentStreak).toBe(30);
    expect(res.longestStreak).toBe(30);
    expect(res.verifiedDays).toBe(30);
    expect(res.missedDays).toBe(0);
    expect(res.submissionCompletionPercent).toBe(100);
    expect(res.verifiedCompletionPercent).toBe(100);
  });

  it("disqualifies participant on Day 13 miss while preserving Days 1-12 and longest streak", () => {
    const schedule = buildSchedule();
    // Submit Days 1..12 and Day 14 (skip Day 13)
    const submissions = schedule
      .filter((d) => d.dayNumber <= 12 || d.dayNumber === 14)
      .map((d) => ({
        challengeDayId: d.id,
        dayNumber: d.dayNumber,
        verificationStatus: "verified" as const,
        taskCount: 2,
      }));

    // Evaluate on Day 15 noon IST (Day 13 window is closed, Day 14 submitted, Day 15 activity day)
    const nowMs = midnightInTimezoneToUtc("2026-12-15", "Asia/Kolkata").getTime() + 12 * 3600_000;
    const res = evaluateParticipantConsistency({
      schedule,
      submissions,
      goalStatus: "approved",
      nowMs,
    });

    expect(res.eligibilityStatus).toBe("disqualified");
    expect(res.firstMissedDay).toBe(13);
    expect(res.missedDays).toBe(1);
    expect(res.longestStreak).toBe(12);
    expect(res.currentStreak).toBe(1); // reset after Day 13 miss
    expect(res.submittedDays).toBe(13);
    expect(res.verifiedDays).toBe(13);
    expect(res.totalMulearnTasks).toBe(26);
  });

  it("keeps participant with 30 timely submissions awaiting review in pending_final_verification", () => {
    const schedule = buildSchedule();
    const submissions = schedule.map((d) => ({
      challengeDayId: d.id,
      dayNumber: d.dayNumber,
      verificationStatus: d.dayNumber <= 28 ? ("verified" as const) : ("pending_review" as const),
      taskCount: 1,
    }));

    const res = evaluateParticipantConsistency({
      schedule,
      submissions,
      goalStatus: "approved",
      nowMs: midnightInTimezoneToUtc("2027-01-03", "Asia/Kolkata").getTime(),
    });

    expect(res.eligibilityStatus).toBe("pending_final_verification");
    expect(res.missedDays).toBe(0);
    expect(res.pendingReviewDays).toBe(2);
  });

  it("marks participant with 30 submissions and 1 unresolved rejection as not_eligible_rejected", () => {
    const schedule = buildSchedule();
    const submissions = schedule.map((d) => ({
      challengeDayId: d.id,
      dayNumber: d.dayNumber,
      verificationStatus: d.dayNumber === 10 ? ("rejected" as const) : ("verified" as const),
      taskCount: 1,
    }));

    const res = evaluateParticipantConsistency({
      schedule,
      submissions,
      goalStatus: "approved",
      nowMs: midnightInTimezoneToUtc("2027-01-03", "Asia/Kolkata").getTime(),
    });

    expect(res.eligibilityStatus).toBe("not_eligible_rejected");
    expect(res.rejectedDays).toBe(1);
  });

  it("does not classify an currently open submission window as missed", () => {
    const schedule = buildSchedule();
    // Day 1 submission window opens on Dec 2 00:00 IST; evaluate on Dec 2 noon IST
    const nowMs = midnightInTimezoneToUtc("2026-12-02", "Asia/Kolkata").getTime() + 12 * 3600_000;
    const res = evaluateParticipantConsistency({
      schedule,
      submissions: [],
      goalStatus: "approved",
      nowMs,
    });

    expect(res.missedDays).toBe(0);
    expect(res.eligibilityStatus).toBe("maintaining_consistency");
    expect(res.days[0]?.status).toBe("window_open");
  });
});
