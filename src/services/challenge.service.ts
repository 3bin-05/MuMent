import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  Timestamp,
  type Firestore,
} from "firebase/firestore";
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

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return null;
}

export async function fetchChallengeAndSchedule(db: Firestore): Promise<{
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
}> {
  const challengeRef = doc(db, "challenges", PRIMARY_CHALLENGE_ID);
  const snap = await getDoc(challengeRef);

  if (!snap.exists()) {
    return {
      challenge: defaultChallengeSummary(),
      schedule: buildFallbackSchedule(),
    };
  }

  const d = snap.data() as Record<string, unknown>;
  const startDate =
    typeof d["activityStartDate"] === "string" && d["activityStartDate"].trim()
      ? d["activityStartDate"].trim()
      : DEFAULT_PROGRAMME_START_DATE;
  const durationDays = Number(d["durationDays"] ?? DEFAULT_DURATION_DAYS);
  const timezone = String(d["timezone"] ?? DEFAULT_TIMEZONE);
  const endDate =
    typeof d["activityEndDate"] === "string" && d["activityEndDate"].trim()
      ? d["activityEndDate"].trim()
      : addCalendarDays(startDate, durationDays - 1);

  const challenge: ChallengeSummary = {
    id: snap.id,
    slug: String(d["slug"] ?? snap.id),
    name: String(d["name"] ?? PROGRAMME_NAME),
    description: String(d["description"] ?? ""),
    activityStartDate: startDate,
    activityEndDate: endDate,
    durationDays,
    timezone,
    registrationOpenAt: toIso(d["registrationOpenAt"]),
    registrationCloseAt: toIso(d["registrationCloseAt"]),
    status: (d["status"] as ChallengeSummary["status"]) ?? "registration_open",
    requiredHashtags: Array.isArray(d["requiredHashtags"])
      ? d["requiredHashtags"].map(String)
      : [...DEFAULT_REQUIRED_HASHTAGS],
    config: {
      ...DEFAULT_CHALLENGE_CONFIG,
      ...((d["config"] as Partial<ChallengeSummary["config"]>) ?? {}),
    },
    rulesLockedAt: toIso(d["rulesLockedAt"]),
  };

  const daysSnap = await getDocs(
    query(collection(db, "challenges", challenge.id, "days"), orderBy("dayNumber", "asc"))
  );

  const schedule: ChallengeDaySchedule[] =
    daysSnap.docs.length > 0
      ? daysSnap.docs.map((dayDoc) => {
          const raw = dayDoc.data() as Record<string, unknown>;
          const openAt = toIso(raw["submissionOpenAt"]) ?? "";
          const closeAt = toIso(raw["submissionCloseAt"]) ?? "";
          const effective = toIso(raw["effectiveCloseAt"]) ?? closeAt;
          return {
            id: dayDoc.id,
            challengeId: challenge.id,
            dayNumber: Number(raw["dayNumber"]),
            activityDate: String(raw["activityDate"]),
            submissionOpenAt: openAt,
            submissionCloseAt: closeAt,
            effectiveCloseAt: effective,
          };
        })
      : buildFallbackSchedule(startDate, durationDays, timezone);

  return { challenge, schedule };
}
