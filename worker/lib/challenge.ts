import { asc, desc, eq } from "drizzle-orm";
import {
  challengeDays,
  challengeIncidents,
  challenges,
  enrollments,
  personalGoals,
  submissions,
  submissionTasks,
} from "@shared/database/schema";
import {
  DEFAULT_CHALLENGE_CONFIG,
  DEFAULT_DURATION_DAYS,
  DEFAULT_REQUIRED_HASHTAGS,
  DEFAULT_TIMEZONE,
  PROGRAMME_NAME,
} from "@shared/constants/programme";
import { generateChallengeSchedule } from "@shared/challenge-time";
import { evaluateParticipantConsistency, type ConsistencySummary } from "@shared/eligibility";
import type {
  ChallengeConfig,
  ChallengeDaySchedule,
  ChallengeSummary,
  GoalVerificationStatus,
} from "@shared/types/domain";
import type { RequestContext } from "@worker/types";

export function parseChallengeRow(row: typeof challenges.$inferSelect): ChallengeSummary {
  let hashtags: string[] = [...DEFAULT_REQUIRED_HASHTAGS];
  try {
    const parsed = JSON.parse(row.requiredHashtagsJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      hashtags = parsed.map(String);
    }
  } catch {
    // Keep defaults
  }

  let config: ChallengeConfig = { ...DEFAULT_CHALLENGE_CONFIG };
  try {
    const parsed = JSON.parse(row.configJson) as Partial<ChallengeConfig>;
    config = { ...DEFAULT_CHALLENGE_CONFIG, ...parsed };
  } catch {
    // Keep defaults
  }

  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    activityStartDate: row.activityStartDate,
    activityEndDate: row.activityEndDate,
    durationDays: row.durationDays,
    timezone: row.timezone,
    registrationOpenAt: row.registrationOpenAt,
    registrationCloseAt: row.registrationCloseAt,
    status: row.status,
    requiredHashtags: hashtags,
    config,
    rulesLockedAt: row.rulesLockedAt,
  };
}

/**
 * Loads the primary active/configured challenge (never fabricates official dates).
 * If no challenge row exists yet in a fresh DB, returns an unconfigured draft summary.
 */
export async function getPrimaryChallenge(ctx: RequestContext): Promise<ChallengeSummary | null> {
  const rows = await ctx.db
    .select()
    .from(challenges)
    .orderBy(desc(challenges.createdAt))
    .limit(1);

  if (rows[0]) {
    return parseChallengeRow(rows[0]);
  }
  return null;
}

export async function ensureDefaultChallengeRecord(ctx: RequestContext): Promise<ChallengeSummary> {
  const existing = await getPrimaryChallenge(ctx);
  if (existing) return existing;

  const id = "audere-26";
  const nowIso = new Date(ctx.nowMs).toISOString();
  await ctx.db
    .insert(challenges)
    .values({
      id,
      slug: "audere-26",
      name: PROGRAMME_NAME,
      description:
        "30-day consistency and upskilling initiative by µLearn SBC under AUDERE ’26 at Sree Buddha College of Engineering.",
      activityStartDate: null,
      activityEndDate: null,
      durationDays: DEFAULT_DURATION_DAYS,
      timezone: DEFAULT_TIMEZONE,
      registrationOpenAt: null,
      registrationCloseAt: null,
      status: "registration_open",
      requiredHashtagsJson: JSON.stringify(DEFAULT_REQUIRED_HASHTAGS),
      configJson: JSON.stringify(DEFAULT_CHALLENGE_CONFIG),
      rulesLockedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .onConflictDoNothing();

  const row = await ctx.db.select().from(challenges).where(eq(challenges.id, id)).limit(1);
  return parseChallengeRow(row[0]!);
}

/**
 * Loads the precomputed challenge schedule along with any approved incident extensions.
 */
export async function getChallengeSchedule(
  ctx: RequestContext,
  challengeId: string
): Promise<ChallengeDaySchedule[]> {
  const dayRows = await ctx.db
    .select()
    .from(challengeDays)
    .where(eq(challengeDays.challengeId, challengeId))
    .orderBy(asc(challengeDays.dayNumber));

  const incidents = await ctx.db
    .select()
    .from(challengeIncidents)
    .where(eq(challengeIncidents.challengeId, challengeId));

  const extByDayId = new Map<string, string>();
  for (const inc of incidents) {
    if (inc.status === "approved_extension" && inc.challengeDayId && inc.extendedCloseAt) {
      const prev = extByDayId.get(inc.challengeDayId);
      if (!prev || inc.extendedCloseAt > prev) {
        extByDayId.set(inc.challengeDayId, inc.extendedCloseAt);
      }
    }
  }

  return dayRows.map((d) => {
    const extended = extByDayId.get(d.id);
    const effectiveCloseAt =
      extended && extended > d.submissionCloseAt ? extended : d.submissionCloseAt;
    return {
      id: d.id,
      challengeId: d.challengeId,
      dayNumber: d.dayNumber,
      activityDate: d.activityDate,
      submissionOpenAt: d.submissionOpenAt,
      submissionCloseAt: d.submissionCloseAt,
      effectiveCloseAt,
    };
  });
}

/**
 * Rebuilds `challenge_days` rows when an administrator configures `activityStartDate`.
 */
export async function syncChallengeScheduleDays(
  ctx: RequestContext,
  challengeId: string,
  activityStartDate: string,
  durationDays: number,
  timeZone: string
): Promise<void> {
  const generated = generateChallengeSchedule(activityStartDate, durationDays, timeZone);
  const existingDays = await ctx.db
    .select()
    .from(challengeDays)
    .where(eq(challengeDays.challengeId, challengeId));

  const existingByDayNum = new Map(existingDays.map((d) => [d.dayNumber, d]));
  const nowIso = new Date(ctx.nowMs).toISOString();

  for (const g of generated) {
    const current = existingByDayNum.get(g.dayNumber);
    if (current) {
      await ctx.db
        .update(challengeDays)
        .set({
          activityDate: g.activityDate,
          submissionOpenAt: g.submissionOpenAt,
          submissionCloseAt: g.submissionCloseAt,
        })
        .where(eq(challengeDays.id, current.id));
    } else {
      await ctx.db.insert(challengeDays).values({
        id: crypto.randomUUID(),
        challengeId,
        dayNumber: g.dayNumber,
        activityDate: g.activityDate,
        submissionOpenAt: g.submissionOpenAt,
        submissionCloseAt: g.submissionCloseAt,
        createdAt: nowIso,
      });
    }
  }
}

export async function getEnrollmentWithEvaluation(
  ctx: RequestContext,
  userId: string,
  challenge: ChallengeSummary
): Promise<{
  enrollment: typeof enrollments.$inferSelect | null;
  goal: typeof personalGoals.$inferSelect | null;
  schedule: ChallengeDaySchedule[];
  consistency: ConsistencySummary;
}> {
  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(eq(enrollments.userId, userId))
    .limit(1);

  const enrollment = enrollmentRows.find((e) => e.challengeId === challenge.id) ?? enrollmentRows[0] ?? null;
  const schedule = await getChallengeSchedule(ctx, challenge.id);

  if (!enrollment) {
    return {
      enrollment: null,
      goal: null,
      schedule,
      consistency: evaluateParticipantConsistency({
        schedule,
        submissions: [],
        goalStatus: null,
        nowMs: ctx.nowMs,
        timeZone: challenge.timezone,
      }),
    };
  }

  const goalRows = await ctx.db
    .select()
    .from(personalGoals)
    .where(eq(personalGoals.enrollmentId, enrollment.id))
    .limit(1);
  const goal = goalRows[0] ?? null;

  const subRows = await ctx.db
    .select({
      id: submissions.id,
      challengeDayId: submissions.challengeDayId,
      dayNumber: submissions.dayNumber,
      verificationStatus: submissions.verificationStatus,
    })
    .from(submissions)
    .where(eq(submissions.enrollmentId, enrollment.id));

  const taskRows = await ctx.db
    .select({
      submissionId: submissionTasks.submissionId,
    })
    .from(submissionTasks)
    .innerJoin(submissions, eq(submissionTasks.submissionId, submissions.id))
    .where(eq(submissions.enrollmentId, enrollment.id));

  const taskCountMap = new Map<string, number>();
  for (const t of taskRows) {
    taskCountMap.set(t.submissionId, (taskCountMap.get(t.submissionId) ?? 0) + 1);
  }

  const consistency = evaluateParticipantConsistency({
    schedule,
    submissions: subRows.map((s) => ({
      challengeDayId: s.challengeDayId,
      dayNumber: s.dayNumber,
      verificationStatus: s.verificationStatus,
      taskCount: taskCountMap.get(s.id) ?? 0,
    })),
    goalStatus: (goal?.verificationStatus ?? null) as GoalVerificationStatus | null,
    nowMs: ctx.nowMs,
    timeZone: challenge.timezone,
  });

  // Synchronize authoritative eligibility status onto enrollment when changed
  if (
    enrollment.eligibilityStatus !== consistency.eligibilityStatus ||
    enrollment.firstMissedDay !== consistency.firstMissedDay
  ) {
    await ctx.db
      .update(enrollments)
      .set({
        eligibilityStatus: consistency.eligibilityStatus,
        firstMissedDay: consistency.firstMissedDay,
        disqualificationReason:
          consistency.eligibilityStatus === "disqualified"
            ? consistency.eligibilityReason
            : null,
        completedAt:
          consistency.eligibilityStatus === "eligible"
            ? enrollment.completedAt ?? new Date(ctx.nowMs).toISOString()
            : null,
      })
      .where(eq(enrollments.id, enrollment.id));
  }

  return {
    enrollment,
    goal,
    schedule,
    consistency,
  };
}
