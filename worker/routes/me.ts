import { and, eq } from "drizzle-orm";
import {
  enrollments,
  evidenceFiles,
  notifications,
  personalGoals,
  studentProfiles,
  users,
} from "@shared/database/schema";
import { POLICY_VERSION } from "@shared/constants/programme";
import {
  normalizeMuId,
  onboardingRegistrationSchema,
  profileUpdateSchema,
} from "@shared/validation/schemas";
import { requireAuthenticatedUser } from "@worker/lib/auth";
import { ensureDefaultChallengeRecord } from "@worker/lib/challenge";
import {
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  jsonResponse,
} from "@worker/lib/errors";
import { createNotification } from "@worker/lib/notifications";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import { verifyTurnstileToken } from "@worker/lib/turnstile";
import type { RequestContext } from "@worker/types";

export async function handleGetMe(request: Request, ctx: RequestContext): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const profileRows = await ctx.db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, user.id))
    .limit(1);

  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(and(eq(enrollments.userId, user.id), eq(enrollments.challengeId, challenge.id)))
    .limit(1);

  const enrollment = enrollmentRows[0] ?? null;
  let goal = null;
  if (enrollment) {
    const goalRows = await ctx.db
      .select()
      .from(personalGoals)
      .where(eq(personalGoals.enrollmentId, enrollment.id))
      .limit(1);
    goal = goalRows[0] ?? null;
  }

  const unreadRows = await ctx.db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, 0)));

  return jsonResponse(
    {
      user,
      studentProfile: profileRows[0] ?? null,
      challenge,
      enrollment,
      goal,
      unreadNotificationCount: unreadRows.length,
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

export async function handleRegisterOnboarding(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "profile_update");

  const rawBody = await request.json().catch(() => null);
  const parsed = onboardingRegistrationSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid registration input.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const remoteIp = request.headers.get("CF-Connecting-IP");
  await verifyTurnstileToken(input.turnstileToken, remoteIp, ctx.env);

  const challenge = await ensureDefaultChallengeRecord(ctx);
  if (
    challenge.status !== "registration_open" &&
    challenge.status !== "active" &&
    challenge.status !== "draft"
  ) {
    throw new BusinessRuleError(
      "REGISTRATION_CLOSED",
      "Registration for this challenge cohort is currently closed."
    );
  }

  if (
    challenge.config.eligibleDepartments.length > 0 &&
    !challenge.config.eligibleDepartments.includes(input.department)
  ) {
    throw new BadRequestError("Selected department is not in the eligible list.");
  }

  if (
    challenge.config.eligibleDivisions.length > 0 &&
    !challenge.config.eligibleDivisions.includes(input.division)
  ) {
    throw new BadRequestError("Selected class/division is not in the eligible list.");
  }

  const normalizedMuId = normalizeMuId(input.muId);

  // Check if user already completed onboarding
  const existingProfile = await ctx.db
    .select()
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, user.id))
    .limit(1);

  if (existingProfile[0]) {
    throw new ConflictError("ALREADY_REGISTERED", "Student onboarding has already been completed.");
  }

  // Check if µ-ID is already claimed by another participant
  const existingMuId = await ctx.db
    .select({ userId: studentProfiles.userId })
    .from(studentProfiles)
    .where(eq(studentProfiles.normalizedMuId, normalizedMuId))
    .limit(1);

  if (existingMuId[0] && existingMuId[0].userId !== user.id) {
    throw new ConflictError(
      "MUID_ALREADY_REGISTERED",
      "This µ-ID is already registered to another participant."
    );
  }

  let nextAvatarUrl = user.avatarUrl;
  if (!input.useOAuthAvatar && input.avatarEvidenceId) {
    const evRows = await ctx.db
      .select()
      .from(evidenceFiles)
      .where(
        and(
          eq(evidenceFiles.id, input.avatarEvidenceId),
          eq(evidenceFiles.ownerUserId, user.id),
          eq(evidenceFiles.purpose, "profile_avatar"),
          eq(evidenceFiles.uploadStatus, "uploaded")
        )
      )
      .limit(1);
    if (!evRows[0]) {
      throw new BadRequestError("Uploaded profile picture could not be verified.");
    }
    nextAvatarUrl = `/api/evidence/${evRows[0].id}`;
    await ctx.db
      .update(evidenceFiles)
      .set({ uploadStatus: "attached" })
      .where(eq(evidenceFiles.id, evRows[0].id));
  }

  const nowIso = new Date(ctx.nowMs).toISOString();
  const profileId = crypto.randomUUID();
  const enrollmentId = crypto.randomUUID();

  try {
    await ctx.db.insert(studentProfiles).values({
      id: profileId,
      userId: user.id,
      department: input.department,
      division: input.division,
      academicYear: input.academicYear || null,
      muId: input.muId.trim(),
      normalizedMuId,
      linkedinUrl: input.linkedinUrl,
      profileCompleted: 1,
      rulesAcknowledged: 1,
      acknowledgedAt: nowIso,
      policyVersion: POLICY_VERSION,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await ctx.db
      .insert(enrollments)
      .values({
        id: enrollmentId,
        userId: user.id,
        challengeId: challenge.id,
        enrollmentStatus: "active",
        enrolledAt: nowIso,
        eligibilityStatus: "not_started",
      })
      .onConflictDoNothing();

    // Update ONLY explicitly allowlisted user identity fields; NEVER touch role.
    await ctx.db
      .update(users)
      .set({
        fullName: input.fullName,
        avatarUrl: nextAvatarUrl,
        onboardingCompleted: 1,
        updatedAt: nowIso,
      })
      .where(eq(users.id, user.id));
  } catch {
    throw new ConflictError(
      "REGISTRATION_CONFLICT",
      "A registration conflict occurred (duplicate µ-ID or account). Please verify your details."
    );
  }

  await createNotification(ctx, {
    userId: user.id,
    type: "registration_completed",
    title: "Welcome to µMENT",
    message:
      "Your registration for AUDERE ’26 is complete. Next step: submit your 30-day personal goal for µLearn SBC review.",
    resourceType: "enrollment",
    resourceId: enrollmentId,
    dedupKey: `reg_complete:${challenge.id}`,
  });

  const updatedUser = (
    await ctx.db.select().from(users).where(eq(users.id, user.id)).limit(1)
  )[0]!;
  const profile = (
    await ctx.db.select().from(studentProfiles).where(eq(studentProfiles.id, profileId)).limit(1)
  )[0]!;

  return jsonResponse(
    {
      user: {
        ...updatedUser,
        onboardingCompleted: updatedUser.onboardingCompleted === 1,
      },
      studentProfile: profile,
      enrollmentId,
    },
    201,
    ctx.requestId
  );
}

export async function handlePatchMe(request: Request, ctx: RequestContext): Promise<Response> {
  const user = await requireAuthenticatedUser(request, ctx);
  await enforceUserRateLimit(ctx, user.id, "profile_update");

  const rawBody = await request.json().catch(() => null);
  const parsed = profileUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid or unauthorized profile update fields.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const nowIso = new Date(ctx.nowMs).toISOString();

  let nextAvatarUrl: string | undefined;
  if (input.avatarEvidenceId) {
    const evRows = await ctx.db
      .select()
      .from(evidenceFiles)
      .where(
        and(
          eq(evidenceFiles.id, input.avatarEvidenceId),
          eq(evidenceFiles.ownerUserId, user.id),
          eq(evidenceFiles.purpose, "profile_avatar")
        )
      )
      .limit(1);
    if (!evRows[0]) {
      throw new BadRequestError("Referenced profile image was not found.");
    }
    nextAvatarUrl = `/api/evidence/${evRows[0].id}`;
    await ctx.db
      .update(evidenceFiles)
      .set({ uploadStatus: "attached" })
      .where(eq(evidenceFiles.id, evRows[0].id));
  }

  if (input.fullName !== undefined || nextAvatarUrl !== undefined) {
    await ctx.db
      .update(users)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(nextAvatarUrl !== undefined ? { avatarUrl: nextAvatarUrl } : {}),
        updatedAt: nowIso,
      })
      .where(eq(users.id, user.id));
  }

  if (
    input.department !== undefined ||
    input.division !== undefined ||
    input.academicYear !== undefined ||
    input.linkedinUrl !== undefined
  ) {
    await ctx.db
      .update(studentProfiles)
      .set({
        ...(input.department !== undefined ? { department: input.department } : {}),
        ...(input.division !== undefined ? { division: input.division } : {}),
        ...(input.academicYear !== undefined ? { academicYear: input.academicYear || null } : {}),
        ...(input.linkedinUrl !== undefined ? { linkedinUrl: input.linkedinUrl } : {}),
        updatedAt: nowIso,
      })
      .where(eq(studentProfiles.userId, user.id));
  }

  const updatedUser = (
    await ctx.db.select().from(users).where(eq(users.id, user.id)).limit(1)
  )[0]!;
  const updatedProfile = (
    await ctx.db
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, user.id))
      .limit(1)
  )[0] ?? null;

  return jsonResponse(
    {
      user: {
        ...updatedUser,
        onboardingCompleted: updatedUser.onboardingCompleted === 1,
      },
      studentProfile: updatedProfile,
    },
    200,
    ctx.requestId
  );
}
