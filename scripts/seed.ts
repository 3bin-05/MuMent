import "dotenv/config";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "../shared/database/schema";
import {
  DEFAULT_CHALLENGE_CONFIG,
  DEFAULT_ELIGIBLE_DEPARTMENTS,
  DEFAULT_ELIGIBLE_DIVISIONS,
  DEFAULT_GOAL_CATEGORIES,
  DEFAULT_REQUIRED_HASHTAGS,
  DEFAULT_TIMEZONE,
  POLICY_VERSION,
  PROGRAMME_NAME,
} from "../shared/constants/programme";
import { generateChallengeSchedule } from "../shared/challenge-time";

/**
 * Seeds representative synthetic staging data (500 students, 500 goals, up to 15,000 submissions,
 * tasks, verification logs, notifications, and synthetic admin test identity).
 * Explicitly blocked from executing against production.
 */
async function main() {
  if (process.env.ENVIRONMENT === "production" || process.env.NODE_ENV === "production") {
    throw new Error("REFUSING TO SEED: Staging seed script cannot run against production.");
  }

  const url = process.env.TURSO_DATABASE_URL || "file:./local-staging.db";
  const countArg = Number(process.env.SEED_PARTICIPANTS || "500");
  const daysToSeed = Number(process.env.SEED_DAYS || "30");

  const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
  await client.execute("PRAGMA foreign_keys = ON;");
  const db = drizzle(client, { schema });

  const nowIso = new Date().toISOString();
  const challengeId = "audere-26";
  const startDate = "2026-11-10";
  const schedule = generateChallengeSchedule(startDate, 30, DEFAULT_TIMEZONE);

  await db
    .insert(schema.challenges)
    .values({
      id: challengeId,
      slug: "audere-26",
      name: PROGRAMME_NAME,
      description: "Synthetic staging dataset for AUDERE ’26.",
      activityStartDate: startDate,
      activityEndDate: schedule[schedule.length - 1]!.activityDate,
      durationDays: 30,
      timezone: DEFAULT_TIMEZONE,
      status: "active",
      requiredHashtagsJson: JSON.stringify(DEFAULT_REQUIRED_HASHTAGS),
      configJson: JSON.stringify(DEFAULT_CHALLENGE_CONFIG),
      rulesLockedAt: nowIso,
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .onConflictDoNothing();

  const dayIds: string[] = [];
  for (const d of schedule) {
    const id = `day-${challengeId}-${d.dayNumber}`;
    dayIds.push(id);
    await db
      .insert(schema.challengeDays)
      .values({
        id,
        challengeId,
        dayNumber: d.dayNumber,
        activityDate: d.activityDate,
        submissionOpenAt: d.submissionOpenAt,
        submissionCloseAt: d.submissionCloseAt,
        createdAt: nowIso,
      })
      .onConflictDoNothing();
  }

  // Synthetic test admin account (role assigned directly in DB for staging fixture only)
  const adminId = "synthetic-admin-1";
  await db
    .insert(schema.users)
    .values({
      id: adminId,
      workosUserId: "synthetic_workos_admin_1",
      email: "synthetic-admin@staging.invalid",
      normalizedEmail: "synthetic-admin@staging.invalid",
      role: "admin",
      fullName: "Synthetic Staging Coordinator",
      onboardingCompleted: 1,
      accountStatus: "active",
      createdAt: nowIso,
      updatedAt: nowIso,
    })
    .onConflictDoNothing();

  console.log(`Seeding ${countArg} synthetic students with ${daysToSeed} days...`);

  for (let i = 1; i <= countArg; i++) {
    const userId = `synthetic-student-${i}`;
    const email = `student${i}@staging.invalid`;
    const dept =
      DEFAULT_ELIGIBLE_DEPARTMENTS[i % DEFAULT_ELIGIBLE_DEPARTMENTS.length]!;
    const div = DEFAULT_ELIGIBLE_DIVISIONS[i % DEFAULT_ELIGIBLE_DIVISIONS.length]!;
    const cat = DEFAULT_GOAL_CATEGORIES[i % DEFAULT_GOAL_CATEGORIES.length]!;

    await db
      .insert(schema.users)
      .values({
        id: userId,
        workosUserId: `synthetic_workos_student_${i}`,
        email,
        normalizedEmail: email,
        role: "user",
        fullName: `Synthetic Student ${i}`,
        onboardingCompleted: 1,
        accountStatus: "active",
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .onConflictDoNothing();

    await db
      .insert(schema.studentProfiles)
      .values({
        id: `prof-${i}`,
        userId,
        department: dept,
        division: div,
        academicYear: "First Year",
        muId: `student${i}@mulearn`,
        normalizedMuId: `student${i}@mulearn`,
        linkedinUrl: `https://www.linkedin.com/in/synthetic-student-${i}`,
        profileCompleted: 1,
        rulesAcknowledged: 1,
        acknowledgedAt: nowIso,
        policyVersion: POLICY_VERSION,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .onConflictDoNothing();

    const enrollmentId = `enr-${i}`;
    await db
      .insert(schema.enrollments)
      .values({
        id: enrollmentId,
        userId,
        challengeId,
        enrollmentStatus: "active",
        enrolledAt: nowIso,
        eligibilityStatus: "maintaining_consistency",
      })
      .onConflictDoNothing();

    await db
      .insert(schema.personalGoals)
      .values({
        id: `goal-${i}`,
        enrollmentId,
        title: `30-day ${cat} sprint #${i}`,
        category: cat,
        description: `Daily practice commitment for synthetic staging validation #${i}.`,
        expectedOutcome: `Complete 30 days of documented progress in ${cat}.`,
        verificationStatus: "approved",
        reviewerId: adminId,
        approvedAt: nowIso,
        version: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .onConflictDoNothing();

    const maxDay = i % 10 === 0 ? Math.min(daysToSeed, 12) : daysToSeed;
    for (let d = 1; d <= maxDay; d++) {
      const subId = `sub-${i}-${d}`;
      const status = d <= 20 ? "verified" : "pending_review";
      await db
        .insert(schema.submissions)
        .values({
          id: subId,
          enrollmentId,
          challengeDayId: dayIds[d - 1]!,
          dayNumber: d,
          activityDescription: `Completed Day ${d} milestone towards ${cat} goal.`,
          linkedinPostUrl: `https://www.linkedin.com/posts/synthetic-${i}-day-${d}`,
          declaredHashtagsJson: JSON.stringify(DEFAULT_REQUIRED_HASHTAGS),
          verificationStatus: status,
          reviewerId: status === "verified" ? adminId : null,
          submittedAt: nowIso,
          reviewedAt: status === "verified" ? nowIso : null,
          version: 1,
        })
        .onConflictDoNothing();

      await db
        .insert(schema.submissionTasks)
        .values({
          id: `task-${i}-${d}`,
          submissionId: subId,
          title: `µLearn Daily Task Day ${d}`,
          taskUrl: `https://app.mulearn.org/task/${d}`,
          sortOrder: 0,
          createdAt: nowIso,
        })
        .onConflictDoNothing();
    }
  }

  console.log("Staging seed completed.");
  client.close();
}

main().catch((err) => {
  console.error("Staging seed error:", err);
  process.exit(1);
});
