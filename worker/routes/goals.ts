import { and, desc, eq } from "drizzle-orm";
import {
  enrollments,
  personalGoalRevisions,
  personalGoals,
} from "@shared/database/schema";
import { personalGoalSchema } from "@shared/validation/schemas";
import { requireAuthenticatedUser } from "@worker/lib/auth";
import { ensureDefaultChallengeRecord } from "@worker/lib/challenge";
import {
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "@worker/lib/errors";
import { createNotification } from "@worker/lib/notifications";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import type { RequestContext } from "@worker/types";

export async function handleGetGoals(request: Request, ctx: RequestContext): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.userId, user.id), eq(enrollments.challengeId, challenge.id)))
    .limit(1);

  const enrollment = enrollmentRows[0];
  if (!enrollment) {
    return jsonResponse({ goal: null, revisions: [] }, 200, ctx.requestId);
  }

  const goalRows = await ctx.db
    .select()
    .from(personalGoals)
    .where(eq(personalGoals.enrollmentId, enrollment.id))
    .limit(1);

  const goal = goalRows[0] ?? null;
  if (!goal) {
    return jsonResponse({ goal: null, revisions: [] }, 200, ctx.requestId);
  }

  const revisions = await ctx.db
    .select()
    .from(personalGoalRevisions)
    .where(eq(personalGoalRevisions.goalId, goal.id))
    .orderBy(desc(personalGoalRevisions.version));

  return jsonResponse({ goal, revisions }, 200, ctx.requestId);
}

export async function handleCreateGoal(request: Request, ctx: RequestContext): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "profile_update");

  if (!user.onboardingCompleted) {
    throw new BusinessRuleError(
      "ONBOARDING_INCOMPLETE",
      "Complete student onboarding before setting a personal goal."
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = personalGoalSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid personal goal details.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.userId, user.id), eq(enrollments.challengeId, challenge.id)))
    .limit(1);

  const enrollment = enrollmentRows[0];
  if (!enrollment) {
    throw new BusinessRuleError("NO_ENROLLMENT", "Active challenge enrollment was not found.");
  }

  const existingGoal = await ctx.db
    .select()
    .from(personalGoals)
    .where(eq(personalGoals.enrollmentId, enrollment.id))
    .limit(1);

  if (existingGoal[0]) {
    throw new ConflictError(
      "GOAL_ALREADY_EXISTS",
      "You already have a personal goal for this challenge. Edit or revise the existing goal instead."
    );
  }

  const nowIso = new Date(ctx.nowMs).toISOString();
  const goalId = crypto.randomUUID();
  const input = parsed.data;

  await ctx.db.insert(personalGoals).values({
    id: goalId,
    enrollmentId: enrollment.id,
    title: input.title,
    category: input.category,
    description: input.description,
    expectedOutcome: input.expectedOutcome,
    verificationStatus: "pending_review",
    version: 1,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  await ctx.db.insert(personalGoalRevisions).values({
    id: crypto.randomUUID(),
    goalId,
    version: 1,
    title: input.title,
    category: input.category,
    description: input.description,
    expectedOutcome: input.expectedOutcome,
    verificationStatus: "pending_review",
    createdAt: nowIso,
  });

  await createNotification(ctx, {
    userId: user.id,
    type: "goal_submitted",
    title: "Personal goal submitted for review",
    message: `Your goal "${input.title}" is pending verification by µLearn SBC.`,
    resourceType: "goal",
    resourceId: goalId,
    dedupKey: `goal_submitted:${goalId}:v1`,
  });

  const created = (
    await ctx.db.select().from(personalGoals).where(eq(personalGoals.id, goalId)).limit(1)
  )[0]!;

  return jsonResponse({ goal: created }, 201, ctx.requestId);
}

export async function handleUpdateGoal(
  request: Request,
  ctx: RequestContext,
  goalId: string
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "profile_update");

  const goalRows = await ctx.db
    .select()
    .from(personalGoals)
    .where(eq(personalGoals.id, goalId))
    .limit(1);

  const goal = goalRows[0];
  if (!goal) {
    throw new NotFoundError("Personal goal not found.");
  }

  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(eq(enrollments.id, goal.enrollmentId))
    .limit(1);

  const enrollment = enrollmentRows[0];
  if (!enrollment || enrollment.userId !== user.id) {
    throw new ForbiddenError("FORBIDDEN", "You do not have permission to edit this personal goal.");
  }

  const challenge = await ensureDefaultChallengeRecord(ctx);
  if (
    goal.verificationStatus === "approved" &&
    !challenge.config.allowGoalRevisionAfterApproval
  ) {
    throw new BusinessRuleError(
      "GOAL_LOCKED",
      "Approved personal goals are locked against modification."
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = personalGoalSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid personal goal update.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const nowIso = new Date(ctx.nowMs).toISOString();
  const nextVersion = goal.version + 1;
  const input = parsed.data;

  await ctx.db
    .update(personalGoals)
    .set({
      title: input.title,
      category: input.category,
      description: input.description,
      expectedOutcome: input.expectedOutcome,
      verificationStatus: "pending_review",
      reviewerId: null,
      reviewerRemarks: null,
      approvedAt: null,
      version: nextVersion,
      updatedAt: nowIso,
    })
    .where(eq(personalGoals.id, goal.id));

  await ctx.db.insert(personalGoalRevisions).values({
    id: crypto.randomUUID(),
    goalId: goal.id,
    version: nextVersion,
    title: input.title,
    category: input.category,
    description: input.description,
    expectedOutcome: input.expectedOutcome,
    verificationStatus: "pending_review",
    createdAt: nowIso,
  });

  await createNotification(ctx, {
    userId: user.id,
    type: "goal_submitted",
    title: "Personal goal updated for review",
    message: `Your revised goal "${input.title}" (v${nextVersion}) is awaiting µLearn SBC review.`,
    resourceType: "goal",
    resourceId: goal.id,
    dedupKey: `goal_submitted:${goal.id}:v${nextVersion}`,
  });

  const updated = (
    await ctx.db.select().from(personalGoals).where(eq(personalGoals.id, goal.id)).limit(1)
  )[0]!;

  return jsonResponse({ goal: updated }, 200, ctx.requestId);
}
