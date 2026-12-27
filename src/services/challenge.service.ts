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
import {
  DEFAULT_CHALLENGE_CONFIG,
  DEFAULT_DURATION_DAYS,
  DEFAULT_PROGRAMME_START_DATE,
  DEFAULT_REQUIRED_HASHTAGS,
  DEFAULT_TIMEZONE,
  PROGRAMME_NAME,
} from "@shared/constants/programme";
import {
  buildFallbackSchedule,
  defaultChallengeSummary,
  PRIMARY_CHALLENGE_ID,
  resolveChallengeEndDate,
} from "@/services/challenge.defaults";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export { buildFallbackSchedule, defaultChallengeSummary, PRIMARY_CHALLENGE_ID };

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
  const endDate = resolveChallengeEndDate(startDate, durationDays, d["activityEndDate"]);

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
