import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  announcements,
  evidenceFiles,
  notifications,
  submissionRevisions,
  submissions,
  submissionTasks,
  verificationLogs,
} from "@shared/database/schema";
import { findActiveSubmissionDay, getCurrentProgrammeDayNumber, isWindowOpen } from "@shared/challenge-time";
import { dailySubmissionSchema, hasAllRequiredHashtags } from "@shared/validation/schemas";
import { requireAuthenticatedUser } from "@worker/lib/auth";
import {
  ensureDefaultChallengeRecord,
  getEnrollmentWithEvaluation,
} from "@worker/lib/challenge";
import {
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "@worker/lib/errors";
import {
  claimIdempotencySlot,
  completeIdempotencySlot,
  failIdempotencySlot,
  sha256Hex,
} from "@worker/lib/idempotency";
import { createNotification } from "@worker/lib/notifications";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import { verifyTurnstileToken } from "@worker/lib/turnstile";
import type { RequestContext } from "@worker/types";

export async function handleStudentDashboard(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const { enrollment, goal, schedule, consistency } = await getEnrollmentWithEvaluation(
    ctx,
    user.id,
    challenge
  );

  const activeWindow = findActiveSubmissionDay(schedule, ctx.nowMs);
  const nextWindow =
    schedule.find((d) => Date.parse(d.submissionOpenAt) > ctx.nowMs) ?? null;

  let activeDaySubmission: typeof submissions.$inferSelect | null = null;
  let recentSubmissions: Array<{
    submission: typeof submissions.$inferSelect;
    tasks: Array<typeof submissionTasks.$inferSelect>;
  }> = [];

  if (enrollment) {
    const subRows = await ctx.db
      .select()
      .from(submissions)
      .where(eq(submissions.enrollmentId, enrollment.id))
      .orderBy(desc(submissions.dayNumber));

    if (activeWindow) {
      activeDaySubmission =
        subRows.find((s) => s.challengeDayId === activeWindow.id) ?? null;
    }

    const subIds = subRows.map((s) => s.id);
    const allTasks =
      subIds.length > 0
        ? await ctx.db
            .select()
            .from(submissionTasks)
            .where(inArray(submissionTasks.submissionId, subIds))
            .orderBy(asc(submissionTasks.sortOrder))
        : [];

    const tasksBySub = new Map<string, Array<typeof submissionTasks.$inferSelect>>();
    for (const t of allTasks) {
      const list = tasksBySub.get(t.submissionId) ?? [];
      list.push(t);
      tasksBySub.set(t.submissionId, list);
    }

    recentSubmissions = subRows.slice(0, 10).map((s) => ({
      submission: s,
      tasks: tasksBySub.get(s.id) ?? [],
    }));

    // Deduplicated in-app notifications for broken consistency or open window reminder
    if (consistency.missedDays > 0 && consistency.firstMissedDay) {
      await createNotification(ctx, {
        userId: user.id,
        type: "consistency_broken",
        title: "Consistency streak ended",
        message: `Your consistency streak ended on Day ${consistency.firstMissedDay}. Previous submissions remain preserved in your profile.`,
        resourceType: "enrollment",
        resourceId: enrollment.id,
        dedupKey: `consistency_broken:${enrollment.id}:day${consistency.firstMissedDay}`,
      });
    } else if (
      goal?.verificationStatus === "approved" &&
      activeWindow &&
      !activeDaySubmission
    ) {
      await createNotification(ctx, {
        userId: user.id,
        type: "pending_submission_reminder",
        title: `Day ${activeWindow.dayNumber} submission window open`,
        message: `Submit your Day ${activeWindow.dayNumber} personal goal progress, µLearn task, and LinkedIn post before midnight IST.`,
        resourceType: "challenge_day",
        resourceId: activeWindow.id,
        dedupKey: `reminder:${enrollment.id}:${activeWindow.id}`,
      });
    }

    if (consistency.eligibilityStatus === "eligible") {
      await createNotification(ctx, {
        userId: user.id,
        type: "programme_completed",
        title: "30-day µMENT challenge completed!",
        message:
          "All 30 daily submissions are verified. View your completion result in the Result tab.",
        resourceType: "enrollment",
        resourceId: enrollment.id,
        dedupKey: `programme_completed:${enrollment.id}`,
      });
    }
  }

  const recentNotifications = await ctx.db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, user.id))
    .orderBy(desc(notifications.createdAt))
    .limit(10);

  const publishedAnnouncements = await ctx.db
    .select()
    .from(announcements)
    .where(and(eq(announcements.challengeId, challenge.id), eq(announcements.isPublished, 1)))
    .orderBy(desc(announcements.publishedAt))
    .limit(5);

  const currentProgrammeDay = getCurrentProgrammeDayNumber(
    challenge.activityStartDate,
    challenge.durationDays,
    ctx.nowMs,
    challenge.timezone
  );

  return jsonResponse(
    {
      challenge,
      enrollment,
      goal,
      consistency,
      currentProgrammeDay,
      activeWindow,
      activeDaySubmission,
      nextWindow,
      recentSubmissions,
      notifications: recentNotifications.map((n) => ({ ...n, isRead: n.isRead === 1 })),
      announcements: publishedAnnouncements,
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

export async function handleListSubmissions(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const { enrollment, schedule } = await getEnrollmentWithEvaluation(ctx, user.id, challenge);
  if (!enrollment) {
    return jsonResponse({ submissions: [], schedule }, 200, ctx.requestId);
  }

  const subRows = await ctx.db
    .select()
    .from(submissions)
    .where(eq(submissions.enrollmentId, enrollment.id))
    .orderBy(desc(submissions.dayNumber));

  const subIds = subRows.map((s) => s.id);
  const allTasks =
    subIds.length > 0
      ? await ctx.db
          .select()
          .from(submissionTasks)
          .where(inArray(submissionTasks.submissionId, subIds))
          .orderBy(asc(submissionTasks.sortOrder))
      : [];

  const allEvidence =
    subIds.length > 0
      ? await ctx.db
          .select()
          .from(evidenceFiles)
          .where(inArray(evidenceFiles.submissionId, subIds))
      : [];

  const tasksBySub = new Map<string, Array<typeof submissionTasks.$inferSelect>>();
  for (const t of allTasks) {
    const list = tasksBySub.get(t.submissionId) ?? [];
    list.push(t);
    tasksBySub.set(t.submissionId, list);
  }

  const evBySub = new Map<string, Array<typeof evidenceFiles.$inferSelect>>();
  for (const e of allEvidence) {
    if (!e.submissionId || e.uploadStatus === "deleted") continue;
    const list = evBySub.get(e.submissionId) ?? [];
    list.push(e);
    evBySub.set(e.submissionId, list);
  }

  return jsonResponse(
    {
      submissions: subRows.map((s) => ({
        ...s,
        declaredHashtags: JSON.parse(s.declaredHashtagsJson) as string[],
        tasks: tasksBySub.get(s.id) ?? [],
        evidence: evBySub.get(s.id) ?? [],
      })),
      schedule,
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

export async function handleGetSubmissionDetail(
  request: Request,
  ctx: RequestContext,
  submissionId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const subRows = await ctx.db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);
  const sub = subRows[0];
  if (!sub) {
    throw new NotFoundError("Submission not found.");
  }

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const { enrollment, schedule } = await getEnrollmentWithEvaluation(ctx, user.id, challenge);
  if (!enrollment || sub.enrollmentId !== enrollment.id) {
    throw new ForbiddenError("FORBIDDEN", "You cannot access another participant's submission.");
  }

  const tasks = await ctx.db
    .select()
    .from(submissionTasks)
    .where(eq(submissionTasks.submissionId, sub.id))
    .orderBy(asc(submissionTasks.sortOrder));

  const revisions = await ctx.db
    .select()
    .from(submissionRevisions)
    .where(eq(submissionRevisions.submissionId, sub.id))
    .orderBy(desc(submissionRevisions.version));

  const evRows = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(and(eq(evidenceFiles.submissionId, sub.id), eq(evidenceFiles.uploadStatus, "attached")));

  const logs = await ctx.db
    .select()
    .from(verificationLogs)
    .where(and(eq(verificationLogs.targetType, "submission"), eq(verificationLogs.targetId, sub.id)))
    .orderBy(desc(verificationLogs.createdAt));

  const daySchedule = schedule.find((d) => d.id === sub.challengeDayId) ?? null;
  const canEdit = Boolean(
    daySchedule &&
      isWindowOpen(daySchedule, ctx.nowMs) &&
      (sub.verificationStatus === "pending_review" ||
        (sub.verificationStatus === "rejected" &&
          challenge.config.allowRejectedCorrectionWithinWindow))
  );

  return jsonResponse(
    {
      submission: {
        ...sub,
        declaredHashtags: JSON.parse(sub.declaredHashtagsJson) as string[],
      },
      tasks,
      revisions,
      evidence: evRows,
      verificationLogs: logs,
      daySchedule,
      canEdit,
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

export async function handleCreateSubmission(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "submission");

  if (!user.onboardingCompleted) {
    throw new BusinessRuleError("ONBOARDING_INCOMPLETE", "Complete student onboarding first.");
  }

  const idempotencyKey = request.headers.get("Idempotency-Key")?.trim();
  if (!idempotencyKey || idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    throw new BadRequestError("A valid Idempotency-Key header is required.");
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = dailySubmissionSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid daily submission payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const requestHash = await sha256Hex(
    JSON.stringify({
      activityDescription: input.activityDescription,
      learningSummary: input.learningSummary,
      linkedinPostUrl: input.linkedinPostUrl,
      declaredHashtags: input.declaredHashtags,
      tasks: input.tasks,
      evidenceFileId: input.evidenceFileId ?? null,
      additionalEvidenceUrl: input.additionalEvidenceUrl ?? "",
    })
  );

  const replay = await claimIdempotencySlot(
    ctx,
    user.id,
    "create_submission",
    idempotencyKey,
    requestHash
  );
  if (replay) {
    return jsonResponse(replay.body, replay.status, ctx.requestId);
  }

  try {
    await verifyTurnstileToken(
      input.turnstileToken,
      request.headers.get("CF-Connecting-IP"),
      ctx.env
    );

    const challenge = await ensureDefaultChallengeRecord(ctx);
    const { enrollment, goal, schedule, consistency } = await getEnrollmentWithEvaluation(
      ctx,
      user.id,
      challenge
    );

    if (!enrollment) {
      throw new BusinessRuleError("NO_ENROLLMENT", "No active challenge enrollment found.");
    }

    if (!goal || goal.verificationStatus !== "approved") {
      throw new BusinessRuleError(
        "GOAL_NOT_APPROVED",
        "Daily submissions unlock only after your personal goal is approved by µLearn SBC."
      );
    }

    if (
      consistency.eligibilityStatus === "disqualified" &&
      !challenge.config.allowDisqualifiedSubmissions
    ) {
      throw new BusinessRuleError(
        "DISQUALIFIED_SUBMISSIONS_LOCKED",
        "Your consistency streak ended on a missed day and further submissions are disabled for this cohort."
      );
    }

    if (schedule.length === 0) {
      throw new BusinessRuleError(
        "CHALLENGE_NOT_STARTED",
        "Challenge dates have not been configured yet."
      );
    }

    const activeWindow = findActiveSubmissionDay(schedule, ctx.nowMs);
    if (!activeWindow) {
      throw new BusinessRuleError(
        "SUBMISSION_WINDOW_CLOSED",
        "No daily submission window is open right now."
      );
    }

    if (!hasAllRequiredHashtags(input.declaredHashtags, challenge.requiredHashtags)) {
      throw new BusinessRuleError(
        "MISSING_REQUIRED_HASHTAGS",
        `Declare all required programme hashtags: ${challenge.requiredHashtags.join(", ")}`
      );
    }

    if (input.evidenceFileId) {
      const evRows = await ctx.db
        .select()
        .from(evidenceFiles)
        .where(
          and(
            eq(evidenceFiles.id, input.evidenceFileId),
            eq(evidenceFiles.ownerUserId, user.id),
            eq(evidenceFiles.purpose, "submission_evidence")
          )
        )
        .limit(1);
      const ev = evRows[0];
      if (!ev || ev.validationStatus !== "valid" || ev.uploadStatus === "deleted") {
        throw new BadRequestError("Supporting evidence reference is invalid or unverified.");
      }
      if (ev.submissionId) {
        throw new ConflictError("EVIDENCE_ALREADY_ATTACHED", "Evidence file is already attached.");
      }
    }

    const nowIso = new Date(ctx.nowMs).toISOString();
    const submissionId = crypto.randomUUID();
    const declaredHashtagsJson = JSON.stringify(input.declaredHashtags);

    await ctx.db.transaction(async (tx) => {
      await tx.insert(submissions).values({
        id: submissionId,
        enrollmentId: enrollment.id,
        challengeDayId: activeWindow.id,
        dayNumber: activeWindow.dayNumber,
        activityDescription: input.activityDescription,
        learningSummary: input.learningSummary || null,
        linkedinPostUrl: input.linkedinPostUrl,
        declaredHashtagsJson,
        additionalEvidenceUrl: input.additionalEvidenceUrl || null,
        verificationStatus: "pending_review",
        submittedAt: nowIso,
        version: 1,
      });

      for (let i = 0; i < input.tasks.length; i++) {
        const task = input.tasks[i]!;
        await tx.insert(submissionTasks).values({
          id: crypto.randomUUID(),
          submissionId,
          title: task.title,
          taskUrl: task.taskUrl || null,
          description: task.description || null,
          sortOrder: i,
          createdAt: nowIso,
        });
      }

      await tx.insert(submissionRevisions).values({
        id: crypto.randomUUID(),
        submissionId,
        version: 1,
        activityDescription: input.activityDescription,
        learningSummary: input.learningSummary || null,
        linkedinPostUrl: input.linkedinPostUrl,
        declaredHashtagsJson,
        tasksSnapshotJson: JSON.stringify(input.tasks),
        editedByUserId: user.id,
        createdAt: nowIso,
      });

      if (input.evidenceFileId) {
        await tx
          .update(evidenceFiles)
          .set({
            submissionId,
            uploadStatus: "attached",
          })
          .where(eq(evidenceFiles.id, input.evidenceFileId));
      }
    });

    await createNotification(ctx, {
      userId: user.id,
      type: "submission_confirmed",
      title: `Day ${activeWindow.dayNumber} submission received`,
      message: `Your Day ${activeWindow.dayNumber} activity (${activeWindow.activityDate}) has been committed and is pending µLearn SBC review.`,
      resourceType: "submission",
      resourceId: submissionId,
      dedupKey: `sub_confirmed:${submissionId}`,
    });

    const createdSub = (
      await ctx.db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1)
    )[0]!;
    const updatedEval = await getEnrollmentWithEvaluation(ctx, user.id, challenge);

    const responsePayload = {
      submission: {
        ...createdSub,
        declaredHashtags: input.declaredHashtags,
      },
      consistency: updatedEval.consistency,
      confirmedAt: nowIso,
    };

    await completeIdempotencySlot(
      ctx,
      user.id,
      "create_submission",
      idempotencyKey,
      201,
      responsePayload
    );

    return jsonResponse(responsePayload, 201, ctx.requestId);
  } catch (err) {
    // Handle DB UNIQUE(enrollment_id, challenge_day_id) constraint conflict cleanly
    if (err instanceof Error && err.message.toLowerCase().includes("unique")) {
      await failIdempotencySlot(ctx, user.id, "create_submission", idempotencyKey);
      throw new ConflictError(
        "DUPLICATE_SUBMISSION",
        "A submission for this challenge day has already been recorded."
      );
    }
    await failIdempotencySlot(ctx, user.id, "create_submission", idempotencyKey);
    throw err;
  }
}

export async function handleUpdateSubmission(
  request: Request,
  ctx: RequestContext,
  submissionId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "submission");

  const subRows = await ctx.db
    .select()
    .from(submissions)
    .where(eq(submissions.id, submissionId))
    .limit(1);
  const sub = subRows[0];
  if (!sub) throw new NotFoundError("Submission not found.");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const { enrollment, schedule } = await getEnrollmentWithEvaluation(ctx, user.id, challenge);
  if (!enrollment || sub.enrollmentId !== enrollment.id) {
    throw new ForbiddenError("FORBIDDEN", "You cannot edit another participant's submission.");
  }

  const daySchedule = schedule.find((d) => d.id === sub.challengeDayId);
  if (!daySchedule || !isWindowOpen(daySchedule, ctx.nowMs)) {
    throw new BusinessRuleError(
      "WINDOW_CLOSED",
      "Editing is closed because the submission window for this challenge day has ended."
    );
  }

  if (sub.verificationStatus === "verified") {
    throw new BusinessRuleError(
      "SUBMISSION_LOCKED",
      "Verified submissions cannot be edited."
    );
  }

  if (
    sub.verificationStatus === "rejected" &&
    !challenge.config.allowRejectedCorrectionWithinWindow
  ) {
    throw new BusinessRuleError(
      "CORRECTION_DISALLOWED",
      "Rejected submission corrections are not permitted under current challenge policy."
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = dailySubmissionSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid submission update payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  if (!hasAllRequiredHashtags(input.declaredHashtags, challenge.requiredHashtags)) {
    throw new BusinessRuleError(
      "MISSING_REQUIRED_HASHTAGS",
      `Declare all required programme hashtags: ${challenge.requiredHashtags.join(", ")}`
    );
  }

  const nowIso = new Date(ctx.nowMs).toISOString();
  const nextVersion = sub.version + 1;
  const declaredHashtagsJson = JSON.stringify(input.declaredHashtags);

  await ctx.db.transaction(async (tx) => {
    const updated = await tx
      .update(submissions)
      .set({
        activityDescription: input.activityDescription,
        learningSummary: input.learningSummary || null,
        linkedinPostUrl: input.linkedinPostUrl,
        declaredHashtagsJson,
        additionalEvidenceUrl: input.additionalEvidenceUrl || null,
        verificationStatus: "pending_review",
        lastEditedAt: nowIso,
        version: nextVersion,
      })
      .where(and(eq(submissions.id, sub.id), eq(submissions.version, sub.version)));

    if (updated.rowsAffected === 0) {
      throw new ConflictError("CONCURRENT_MODIFICATION", "Submission changed concurrently. Refresh and retry.");
    }

    await tx.delete(submissionTasks).where(eq(submissionTasks.submissionId, sub.id));
    for (let i = 0; i < input.tasks.length; i++) {
      const task = input.tasks[i]!;
      await tx.insert(submissionTasks).values({
        id: crypto.randomUUID(),
        submissionId: sub.id,
        title: task.title,
        taskUrl: task.taskUrl || null,
        description: task.description || null,
        sortOrder: i,
        createdAt: nowIso,
      });
    }

    await tx.insert(submissionRevisions).values({
      id: crypto.randomUUID(),
      submissionId: sub.id,
      version: nextVersion,
      activityDescription: input.activityDescription,
      learningSummary: input.learningSummary || null,
      linkedinPostUrl: input.linkedinPostUrl,
      declaredHashtagsJson,
      tasksSnapshotJson: JSON.stringify(input.tasks),
      editedByUserId: user.id,
      createdAt: nowIso,
    });
  });

  const refreshed = (
    await ctx.db.select().from(submissions).where(eq(submissions.id, sub.id)).limit(1)
  )[0]!;

  return jsonResponse(
    {
      submission: {
        ...refreshed,
        declaredHashtags: input.declaredHashtags,
      },
    },
    200,
    ctx.requestId
  );
}
