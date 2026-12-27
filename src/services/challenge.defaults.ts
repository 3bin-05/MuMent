import { addCalendarDays, generateChallengeSchedule } from "@shared/challenge-time";
import {
  DEFAULT_CHALLENGE_CONFIG,
  DEFAULT_DURATION_DAYS,
  DEFAULT_PROGRAMME_END_DATE,
  DEFAULT_PROGRAMME_START_DATE,
  DEFAULT_REQUIRED_HASHTAGS,
  DEFAULT_TIMEZONE,
  PROGRAMME_NAME,
} from "@shared/constants/programme";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export const PRIMARY_CHALLENGE_ID = "audere-26";

export function buildFallbackSchedule(
  activityStartDate = DEFAULT_PROGRAMME_START_DATE,
  durationDays = DEFAULT_DURATION_DAYS,
  timeZone = DEFAULT_TIMEZONE
): ChallengeDaySchedule[] {
  return generateChallengeSchedule(activityStartDate, durationDays, timeZone).map((d) => ({
    id: `day_${String(d.dayNumber).padStart(2, "0")}`,
    challengeId: PRIMARY_CHALLENGE_ID,
    dayNumber: d.dayNumber,
    activityDate: d.activityDate,
    submissionOpenAt: d.submissionOpenAt,
    submissionCloseAt: d.submissionCloseAt,
    effectiveCloseAt: d.submissionCloseAt,
  }));
}

export function defaultChallengeSummary(): ChallengeSummary {
  return {
    id: PRIMARY_CHALLENGE_ID,
    slug: PRIMARY_CHALLENGE_ID,
    name: PROGRAMME_NAME,
    description:
      "30-day consistency and upskilling initiative by µLearn SBC under AUDERE ’26 at Sree Buddha College of Engineering.",
    activityStartDate: DEFAULT_PROGRAMME_START_DATE,
    activityEndDate: DEFAULT_PROGRAMME_END_DATE,
    durationDays: DEFAULT_DURATION_DAYS,
    timezone: DEFAULT_TIMEZONE,
    registrationOpenAt: null,
    registrationCloseAt: null,
    status: "registration_open",
    requiredHashtags: [...DEFAULT_REQUIRED_HASHTAGS],
    config: { ...DEFAULT_CHALLENGE_CONFIG },
    rulesLockedAt: null,
  };
}

export function resolveChallengeEndDate(
  startDate: string,
  durationDays: number,
  explicitEndDate: unknown
): string {
  if (typeof explicitEndDate === "string" && explicitEndDate.trim()) {
    return explicitEndDate.trim();
  }
  return addCalendarDays(startDate, durationDays - 1);
}
