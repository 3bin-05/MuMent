import "dotenv/config";
import { addCalendarDays, generateChallengeSchedule } from "../shared/challenge-time";
import {
  DEFAULT_CHALLENGE_CONFIG,
  DEFAULT_DURATION_DAYS,
  DEFAULT_PROGRAMME_START_DATE,
  DEFAULT_REQUIRED_HASHTAGS,
  DEFAULT_TIMEZONE,
  PROGRAMME_NAME,
} from "../shared/constants/programme";
import { resolveFirestoreRestTarget, upsertDocument } from "./_firestore-rest";

async function main() {
  const challengeId = process.env.CHALLENGE_ID || "audere-26";
  const activityStartDate = process.env.CHALLENGE_START_DATE || DEFAULT_PROGRAMME_START_DATE;
  const durationDays = DEFAULT_DURATION_DAYS;
  const activityEndDate = addCalendarDays(activityStartDate, durationDays - 1);

  if (
    process.env.ENVIRONMENT === "production" &&
    !process.argv.includes("--allow-production-challenge")
  ) {
    throw new Error(
      "Refusing to seed challenge config in production without --allow-production-challenge flag."
    );
  }

  const target = await resolveFirestoreRestTarget();
  const nowIso = new Date().toISOString();

  await upsertDocument(target, `challenges/${challengeId}`, {
    id: challengeId,
    slug: challengeId,
    name: PROGRAMME_NAME,
    description:
      "30-day consistency and upskilling initiative by µLearn SBC at Sree Buddha College of Engineering under AUDERE ’26.",
    durationDays,
    timezone: DEFAULT_TIMEZONE,
    activityStartDate,
    activityEndDate,
    registrationOpenAt: `${activityStartDate}T00:00:00.000Z`,
    registrationCloseAt: `${activityEndDate}T18:29:59.000Z`,
    status: "registration_open",
    requiredHashtags: [...DEFAULT_REQUIRED_HASHTAGS],
    config: { ...DEFAULT_CHALLENGE_CONFIG },
    rulesLockedAt: null,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  const schedule = generateChallengeSchedule(activityStartDate, durationDays, DEFAULT_TIMEZONE);
  for (const day of schedule) {
    const padded = String(day.dayNumber).padStart(2, "0");
    await upsertDocument(target, `challenges/${challengeId}/days/day_${padded}`, {
      id: `day_${padded}`,
      challengeId,
      dayNumber: day.dayNumber,
      activityDate: day.activityDate,
      submissionOpenAt: day.submissionOpenAt,
      submissionCloseAt: day.submissionCloseAt,
      effectiveCloseAt: day.submissionCloseAt,
    });
  }

  console.log(
    `Seeded challenge "${challengeId}" (${durationDays} precomputed challenge days starting ${activityStartDate}) into Firestore project "${target.projectId}".`
  );
}

main().catch((err) => {
  console.error("Failed to seed Firestore challenge:", err);
  process.exit(1);
});
