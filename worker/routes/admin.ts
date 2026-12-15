import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import {
  announcements,
  auditLogs,
  challengeIncidents,
  challenges,
  enrollments,
  evidenceFiles,
  personalGoalRevisions,
  personalGoals,
  studentProfiles,
  submissionRevisions,
  submissions,
  submissionTasks,
  users,
  verificationLogs,
} from "@shared/database/schema";
import { findActiveSubmissionDay } from "@shared/challenge-time";
import { evaluateParticipantConsistency } from "@shared/eligibility";
import { sanitizeSpreadsheetCell } from "@shared/validation/sanitize";
import {
  adminAnnouncementSchema,
  adminGoalDecisionSchema,
  adminIncidentSchema,
  adminSettingsUpdateSchema,
  adminSubmissionDecisionSchema,
  hasAllRequiredHashtags,
} from "@shared/validation/schemas";
import { requireAdmin } from "@worker/lib/auth";
import {
  ensureDefaultChallengeRecord,
  getChallengeSchedule,
  syncChallengeScheduleDays,
} from "@worker/lib/challenge";
import {
  BadRequestError,
  BusinessRuleError,
  ConflictError,
  jsonResponse,
  NotFoundError,
} from "@worker/lib/errors";
import { createNotification, writeAuditLog } from "@worker/lib/notifications";
import { enforceUserRateLimit } from "@worker/lib/rate-limit";
import type { GoalVerificationStatus } from "@shared/types/domain";
import type { RequestContext } from "@worker/types";

interface ParticipantAggregateRow {
  userId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  onboardingCompleted: boolean;
  accountStatus: string;
  department: string | null;
  division: string | null;
  academicYear: string | null;
  muId: string | null;
  linkedinUrl: string | null;
  enrollmentId: string | null;
  enrolledAt: string | null;
  goalId: string | null;
  goalTitle: string | null;
  goalCategory: string | null;
  goalStatus: GoalVerificationStatus | null;
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  missedDays: number;
  currentStreak: number;
  longestStreak: number;
  totalMulearnTasks: number;
  eligibilityStatus: string;
  eligibilityReason: string;
  firstMissedDay: number | null;
  lastSubmittedAt: string | null;
  submittedTodayOpenWindow: boolean;
}

async function buildParticipantAggregates(ctx: RequestContext) {
  const challenge = await ensureDefaultChallengeRecord(ctx);
  const schedule = await getChallengeSchedule(ctx, challenge.id);
  const activeWindow = findActiveSubmissionDay(schedule, ctx.nowMs);

  const participantUsers = await ctx.db
    .select()
    .from(users)
    .where(eq(users.onboardingCompleted, 1))
    .orderBy(desc(users.createdAt));

  const profiles = await ctx.db.select().from(studentProfiles);
  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));

  const enrollmentRows = await ctx.db
    .select()
    .from(enrollments)
    .where(eq(enrollments.challengeId, challenge.id));
  const enrollmentByUser = new Map(enrollmentRows.map((e) => [e.userId, e]));

  const goalRows = await ctx.db.select().from(personalGoals);
  const goalByEnrollment = new Map(goalRows.map((g) => [g.enrollmentId, g]));

  const subRows = await ctx.db
    .select({
      id: submissions.id,
      enrollmentId: submissions.enrollmentId,
      challengeDayId: submissions.challengeDayId,
      dayNumber: submissions.dayNumber,
      verificationStatus: submissions.verificationStatus,
      submittedAt: submissions.submittedAt,
    })
    .from(submissions);

  const taskRows = await ctx.db
    .select({ submissionId: submissionTasks.submissionId })
    .from(submissionTasks);

  const taskCountBySub = new Map<string, number>();
  for (const t of taskRows) {
    taskCountBySub.set(t.submissionId, (taskCountBySub.get(t.submissionId) ?? 0) + 1);
  }

  const subsByEnrollment = new Map<string, typeof subRows>();
  for (const s of subRows) {
    const list = subsByEnrollment.get(s.enrollmentId) ?? [];
    list.push(s);
    subsByEnrollment.set(s.enrollmentId, list);
  }

  const aggregates: ParticipantAggregateRow[] = [];

  for (const u of participantUsers) {
    const profile = profileByUser.get(u.id) ?? null;
    const enrollment = enrollmentByUser.get(u.id) ?? null;
    const goal = enrollment ? goalByEnrollment.get(enrollment.id) ?? null : null;
    const eSubs = enrollment ? subsByEnrollment.get(enrollment.id) ?? [] : [];

    const consistency = evaluateParticipantConsistency({
      schedule,
      submissions: eSubs.map((s) => ({
        challengeDayId: s.challengeDayId,
        dayNumber: s.dayNumber,
        verificationStatus: s.verificationStatus,
        taskCount: taskCountBySub.get(s.id) ?? 0,
      })),
      goalStatus: (goal?.verificationStatus ?? null) as GoalVerificationStatus | null,
      nowMs: ctx.nowMs,
      timeZone: challenge.timezone,
    });

    const lastSub = eSubs.reduce<string | null>(
      (acc, cur) => (!acc || cur.submittedAt > acc ? cur.submittedAt : acc),
      null
    );

    const submittedTodayOpenWindow = activeWindow
      ? eSubs.some((s) => s.challengeDayId === activeWindow.id)
      : false;

    aggregates.push({
      userId: u.id,
      fullName: u.fullName,
      email: u.email,
      avatarUrl: u.avatarUrl,
      onboardingCompleted: u.onboardingCompleted === 1,
      accountStatus: u.accountStatus,
      department: profile?.department ?? null,
      division: profile?.division ?? null,
      academicYear: profile?.academicYear ?? null,
      muId: profile?.muId ?? null,
      linkedinUrl: profile?.linkedinUrl ?? null,
      enrollmentId: enrollment?.id ?? null,
      enrolledAt: enrollment?.enrolledAt ?? null,
      goalId: goal?.id ?? null,
      goalTitle: goal?.title ?? null,
      goalCategory: goal?.category ?? null,
      goalStatus: (goal?.verificationStatus ?? null) as GoalVerificationStatus | null,
      submittedDays: consistency.submittedDays,
      verifiedDays: consistency.verifiedDays,
      pendingReviewDays: consistency.pendingReviewDays,
      rejectedDays: consistency.rejectedDays,
      missedDays: consistency.missedDays,
      currentStreak: consistency.currentStreak,
      longestStreak: consistency.longestStreak,
      totalMulearnTasks: consistency.totalMulearnTasks,
      eligibilityStatus: consistency.eligibilityStatus,
      eligibilityReason: consistency.eligibilityReason,
      firstMissedDay: consistency.firstMissedDay,
      lastSubmittedAt: lastSub,
      submittedTodayOpenWindow,
    });
  }

  return { challenge, schedule, activeWindow, aggregates };
}

export async function handleAdminOverview(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const { challenge, schedule, activeWindow, aggregates } = await buildParticipantAggregates(ctx);
  const allUsersCount = (
    await ctx.db.select({ count: sql<number>`count(*)` }).from(users)
  )[0]?.count ?? 0;

  const allSubs = await ctx.db
    .select({
      dayNumber: submissions.dayNumber,
      verificationStatus: submissions.verificationStatus,
    })
    .from(submissions);

  const totalTasksCount = (
    await ctx.db.select({ count: sql<number>`count(*)` }).from(submissionTasks)
  )[0]?.count ?? 0;

  const dayTrendsMap = new Map<
    number,
    { dayNumber: number; submitted: number; verified: number; pending: number; rejected: number }
  >();
  for (const d of schedule) {
    dayTrendsMap.set(d.dayNumber, {
      dayNumber: d.dayNumber,
      submitted: 0,
      verified: 0,
      pending: 0,
      rejected: 0,
    });
  }
  for (const s of allSubs) {
    const entry = dayTrendsMap.get(s.dayNumber) ?? {
      dayNumber: s.dayNumber,
      submitted: 0,
      verified: 0,
      pending: 0,
      rejected: 0,
    };
    entry.submitted += 1;
    if (s.verificationStatus === "verified") entry.verified += 1;
    else if (s.verificationStatus === "pending_review") entry.pending += 1;
    else entry.rejected += 1;
    dayTrendsMap.set(s.dayNumber, entry);
  }

  const deptCounts = new Map<string, { department: string; participants: number; eligibleOrConsistent: number }>();
  for (const p of aggregates) {
    const dept = p.department || "Unassigned";
    const row = deptCounts.get(dept) ?? { department: dept, participants: 0, eligibleOrConsistent: 0 };
    row.participants += 1;
    if (p.eligibilityStatus === "maintaining_consistency" || p.eligibilityStatus === "eligible") {
      row.eligibleOrConsistent += 1;
    }
    deptCounts.set(dept, row);
  }

  const summary = {
    totalRegisteredUsers: Number(allUsersCount),
    completedOnboarding: aggregates.length,
    goalsAwaitingApproval: aggregates.filter((a) => a.goalStatus === "pending_review").length,
    approvedGoals: aggregates.filter((a) => a.goalStatus === "approved").length,
    activeParticipants: aggregates.filter((a) => a.goalStatus === "approved" && a.accountStatus === "active").length,
    maintainingConsistency: aggregates.filter((a) => a.eligibilityStatus === "maintaining_consistency").length,
    disqualifiedParticipants: aggregates.filter((a) => a.eligibilityStatus === "disqualified").length,
    completedEligible: aggregates.filter((a) => a.eligibilityStatus === "eligible").length,
    awaitingFinalVerification: aggregates.filter((a) => a.eligibilityStatus === "pending_final_verification").length,
    openWindowSubmissions: activeWindow
      ? aggregates.filter((a) => a.submittedTodayOpenWindow).length
      : 0,
    totalDailySubmissions: allSubs.length,
    verifiedSubmissions: allSubs.filter((s) => s.verificationStatus === "verified").length,
    pendingReviewSubmissions: allSubs.filter((s) => s.verificationStatus === "pending_review").length,
    rejectedSubmissions: allSubs.filter((s) => s.verificationStatus === "rejected").length,
    totalMulearnTasks: Number(totalTasksCount),
  };

  return jsonResponse(
    {
      challenge,
      activeWindow,
      summary,
      dailyTrend: Array.from(dayTrendsMap.values()),
      departmentBreakdown: Array.from(deptCounts.values()),
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminParticipants(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const url = new URL(request.url);
  const search = (url.searchParams.get("q") || "").trim().toLowerCase();
  const department = url.searchParams.get("department") || "";
  const division = url.searchParams.get("division") || "";
  const goalStatus = url.searchParams.get("goalStatus") || "";
  const eligibility = url.searchParams.get("eligibility") || "";
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") || 25)));

  const { aggregates } = await buildParticipantAggregates(ctx);

  const filtered = aggregates.filter((p) => {
    if (search) {
      const hay = `${p.fullName ?? ""} ${p.email} ${p.muId ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    if (department && p.department !== department) return false;
    if (division && p.division !== division) return false;
    if (goalStatus && (p.goalStatus ?? "none") !== goalStatus) return false;
    if (eligibility && p.eligibilityStatus !== eligibility) return false;
    return true;
  });

  const total = filtered.length;
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  return jsonResponse(
    {
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminParticipantDetail(
  request: Request,
  ctx: RequestContext,
  participantUserId: string
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const userRows = await ctx.db
    .select()
    .from(users)
    .where(eq(users.id, participantUserId))
    .limit(1);
  const student = userRows[0];
  if (!student) throw new NotFoundError("Participant not found.");

  const profile =
    (
      await ctx.db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, student.id))
        .limit(1)
    )[0] ?? null;

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const schedule = await getChallengeSchedule(ctx, challenge.id);

  const enrollment =
    (
      await ctx.db
        .select()
        .from(enrollments)
        .where(and(eq(enrollments.userId, student.id), eq(enrollments.challengeId, challenge.id)))
        .limit(1)
    )[0] ?? null;

  const goal = enrollment
    ? (
        await ctx.db
          .select()
          .from(personalGoals)
          .where(eq(personalGoals.enrollmentId, enrollment.id))
          .limit(1)
      )[0] ?? null
    : null;

  const subRows = enrollment
    ? await ctx.db
        .select()
        .from(submissions)
        .where(eq(submissions.enrollmentId, enrollment.id))
        .orderBy(asc(submissions.dayNumber))
    : [];

  const subIds = subRows.map((s) => s.id);
  const tasks =
    subIds.length > 0
      ? await ctx.db
          .select()
          .from(submissionTasks)
          .where(inArray(submissionTasks.submissionId, subIds))
          .orderBy(asc(submissionTasks.sortOrder))
      : [];

  const evRows =
    subIds.length > 0
      ? await ctx.db
          .select()
          .from(evidenceFiles)
          .where(inArray(evidenceFiles.submissionId, subIds))
      : [];

  const logs = enrollment
    ? await ctx.db
        .select()
        .from(verificationLogs)
        .where(eq(verificationLogs.enrollmentId, enrollment.id))
        .orderBy(desc(verificationLogs.createdAt))
    : [];

  const taskCountBySub = new Map<string, number>();
  const tasksBySub = new Map<string, typeof tasks>();
  for (const t of tasks) {
    taskCountBySub.set(t.submissionId, (taskCountBySub.get(t.submissionId) ?? 0) + 1);
    const arr = tasksBySub.get(t.submissionId) ?? [];
    arr.push(t);
    tasksBySub.set(t.submissionId, arr);
  }

  const evBySub = new Map<string, typeof evRows>();
  for (const e of evRows) {
    if (!e.submissionId || e.uploadStatus === "deleted") continue;
    const arr = evBySub.get(e.submissionId) ?? [];
    arr.push(e);
    evBySub.set(e.submissionId, arr);
  }

  const consistency = evaluateParticipantConsistency({
    schedule,
    submissions: subRows.map((s) => ({
      challengeDayId: s.challengeDayId,
      dayNumber: s.dayNumber,
      verificationStatus: s.verificationStatus,
      taskCount: taskCountBySub.get(s.id) ?? 0,
    })),
    goalStatus: (goal?.verificationStatus ?? null) as GoalVerificationStatus | null,
    nowMs: ctx.nowMs,
    timeZone: challenge.timezone,
  });

  // Never expose role-editing capabilities in participant monitoring
  return jsonResponse(
    {
      participant: {
        id: student.id,
        fullName: student.fullName,
        email: student.email,
        workosUserId: student.workosUserId,
        avatarUrl: student.avatarUrl,
        onboardingCompleted: student.onboardingCompleted === 1,
        accountStatus: student.accountStatus,
        createdAt: student.createdAt,
      },
      profile,
      enrollment,
      goal,
      consistency,
      submissions: subRows.map((s) => ({
        ...s,
        declaredHashtags: JSON.parse(s.declaredHashtagsJson) as string[],
        tasks: tasksBySub.get(s.id) ?? [],
        evidence: evBySub.get(s.id) ?? [],
      })),
      verificationLogs: logs,
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminGoalsQueue(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status") || "pending_review";
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") || 25)));

  const rows = await ctx.db
    .select({
      goal: personalGoals,
      enrollment: enrollments,
      user: users,
      profile: studentProfiles,
    })
    .from(personalGoals)
    .innerJoin(enrollments, eq(personalGoals.enrollmentId, enrollments.id))
    .innerJoin(users, eq(enrollments.userId, users.id))
    .leftJoin(studentProfiles, eq(users.id, studentProfiles.userId))
    .orderBy(asc(personalGoals.updatedAt));

  const filtered =
    statusFilter === "all"
      ? rows
      : rows.filter((r) => r.goal.verificationStatus === statusFilter);

  const total = filtered.length;
  const items = filtered.slice((page - 1) * pageSize, page * pageSize).map((r) => ({
    goal: r.goal,
    student: {
      id: r.user.id,
      fullName: r.user.fullName,
      email: r.user.email,
      avatarUrl: r.user.avatarUrl,
      department: r.profile?.department ?? null,
      division: r.profile?.division ?? null,
      muId: r.profile?.muId ?? null,
      linkedinUrl: r.profile?.linkedinUrl ?? null,
    },
  }));

  return jsonResponse(
    {
      items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminGoalDetail(
  request: Request,
  ctx: RequestContext,
  goalId: string
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const goal = (
    await ctx.db.select().from(personalGoals).where(eq(personalGoals.id, goalId)).limit(1)
  )[0];
  if (!goal) throw new NotFoundError("Goal not found.");

  const enrollment = (
    await ctx.db.select().from(enrollments).where(eq(enrollments.id, goal.enrollmentId)).limit(1)
  )[0]!;
  const student = (
    await ctx.db.select().from(users).where(eq(users.id, enrollment.userId)).limit(1)
  )[0]!;
  const profile = (
    await ctx.db
      .select()
      .from(studentProfiles)
      .where(eq(studentProfiles.userId, student.id))
      .limit(1)
  )[0] ?? null;

  const revisions = await ctx.db
    .select()
    .from(personalGoalRevisions)
    .where(eq(personalGoalRevisions.goalId, goal.id))
    .orderBy(desc(personalGoalRevisions.version));

  const logs = await ctx.db
    .select()
    .from(verificationLogs)
    .where(and(eq(verificationLogs.targetType, "goal"), eq(verificationLogs.targetId, goal.id)))
    .orderBy(desc(verificationLogs.createdAt));

  return jsonResponse(
    {
      goal,
      student: {
        id: student.id,
        fullName: student.fullName,
        email: student.email,
        avatarUrl: student.avatarUrl,
        department: profile?.department ?? null,
        division: profile?.division ?? null,
        muId: profile?.muId ?? null,
        linkedinUrl: profile?.linkedinUrl ?? null,
      },
      revisions,
      verificationLogs: logs,
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminGoalDecision(
  request: Request,
  ctx: RequestContext,
  goalId: string
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);

  const rawBody = await request.json().catch(() => null);
  const parsed = adminGoalDecisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid goal review decision.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const goal = (
    await ctx.db.select().from(personalGoals).where(eq(personalGoals.id, goalId)).limit(1)
  )[0];
  if (!goal) throw new NotFoundError("Personal goal not found.");

  const enrollment = (
    await ctx.db.select().from(enrollments).where(eq(enrollments.id, goal.enrollmentId)).limit(1)
  )[0]!;

  const input = parsed.data;
  const nowIso = new Date(ctx.nowMs).toISOString();

  await ctx.db.transaction(async (tx) => {
    // Re-check optimistic lock version atomically
    const result = await tx
      .update(personalGoals)
      .set({
        verificationStatus: input.decision,
        reviewerId: admin.id,
        reviewerRemarks: input.remarks || null,
        approvedAt: input.decision === "approved" ? nowIso : null,
        version: goal.version + 1,
        updatedAt: nowIso,
      })
      .where(and(eq(personalGoals.id, goal.id), eq(personalGoals.version, input.version)));

    if (result.rowsAffected === 0) {
      throw new ConflictError(
        "CONCURRENT_REVIEW",
        "This personal goal was updated by another reviewer. Refresh and review the latest version."
      );
    }

    await tx.insert(verificationLogs).values({
      id: crypto.randomUUID(),
      targetType: "goal",
      targetId: goal.id,
      enrollmentId: enrollment.id,
      reviewerId: admin.id,
      decision: input.decision,
      remarks: input.remarks || null,
      createdAt: nowIso,
    });
  });

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: `goal_${input.decision}`,
    resourceType: "personal_goal",
    resourceId: goal.id,
    metadata: { studentUserId: enrollment.userId, remarks: input.remarks },
  });

  await createNotification(ctx, {
    userId: enrollment.userId,
    type: input.decision === "approved" ? "goal_approved" : "goal_rejected",
    title:
      input.decision === "approved"
        ? "Personal goal approved"
        : "Personal goal requires revision",
    message:
      input.decision === "approved"
        ? `Your personal goal "${goal.title}" has been approved. Daily submissions are unlocked during active challenge windows.`
        : `Your personal goal "${goal.title}" was rejected: ${input.remarks}`,
    resourceType: "goal",
    resourceId: goal.id,
    dedupKey: `goal_decision:${goal.id}:v${goal.version + 1}`,
  });

  const updated = (
    await ctx.db.select().from(personalGoals).where(eq(personalGoals.id, goal.id)).limit(1)
  )[0]!;

  return jsonResponse({ goal: updated }, 200, ctx.requestId);
}

export async function handleAdminSubmissionsQueue(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const url = new URL(request.url);
  const statusFilter = url.searchParams.get("status") || "pending_review";
  const dayFilter = url.searchParams.get("dayNumber");
  const departmentFilter = url.searchParams.get("department") || "";
  const divisionFilter = url.searchParams.get("division") || "";
  const search = (url.searchParams.get("q") || "").trim().toLowerCase();
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") || 25)));

  const rows = await ctx.db
    .select({
      submission: submissions,
      enrollment: enrollments,
      user: users,
      profile: studentProfiles,
    })
    .from(submissions)
    .innerJoin(enrollments, eq(submissions.enrollmentId, enrollments.id))
    .innerJoin(users, eq(enrollments.userId, users.id))
    .leftJoin(studentProfiles, eq(users.id, studentProfiles.userId))
    .orderBy(asc(submissions.submittedAt));

  // Count duplicate LinkedIn URLs for suspicious flagging
  const linkedinUrlCounts = new Map<string, number>();
  for (const r of rows) {
    const key = r.submission.linkedinPostUrl.trim().toLowerCase();
    linkedinUrlCounts.set(key, (linkedinUrlCounts.get(key) ?? 0) + 1);
  }

  const filtered = rows.filter((r) => {
    if (statusFilter !== "all" && r.submission.verificationStatus !== statusFilter) return false;
    if (dayFilter && r.submission.dayNumber !== Number(dayFilter)) return false;
    if (departmentFilter && r.profile?.department !== departmentFilter) return false;
    if (divisionFilter && r.profile?.division !== divisionFilter) return false;
    if (search) {
      const hay = `${r.user.fullName ?? ""} ${r.user.email} ${r.profile?.muId ?? ""}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  // Prioritize unreviewed records first when showing "all"
  if (statusFilter === "all") {
    filtered.sort((a, b) => {
      if (
        a.submission.verificationStatus === "pending_review" &&
        b.submission.verificationStatus !== "pending_review"
      ) {
        return -1;
      }
      if (
        b.submission.verificationStatus === "pending_review" &&
        a.submission.verificationStatus !== "pending_review"
      ) {
        return 1;
      }
      return a.submission.submittedAt.localeCompare(b.submission.submittedAt);
    });
  }

  const total = filtered.length;
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const subIds = pageRows.map((r) => r.submission.id);
  const taskRows =
    subIds.length > 0
      ? await ctx.db
          .select()
          .from(submissionTasks)
          .where(inArray(submissionTasks.submissionId, subIds))
      : [];
  const tasksBySub = new Map<string, typeof taskRows>();
  for (const t of taskRows) {
    const arr = tasksBySub.get(t.submissionId) ?? [];
    arr.push(t);
    tasksBySub.set(t.submissionId, arr);
  }

  const items = pageRows.map((r) => {
    const urlCount = linkedinUrlCounts.get(r.submission.linkedinPostUrl.trim().toLowerCase()) ?? 1;
    return {
      submission: {
        ...r.submission,
        declaredHashtags: JSON.parse(r.submission.declaredHashtagsJson) as string[],
      },
      tasks: tasksBySub.get(r.submission.id) ?? [],
      student: {
        id: r.user.id,
        fullName: r.user.fullName,
        email: r.user.email,
        avatarUrl: r.user.avatarUrl,
        department: r.profile?.department ?? null,
        division: r.profile?.division ?? null,
        muId: r.profile?.muId ?? null,
        linkedinUrl: r.profile?.linkedinUrl ?? null,
      },
      flags: {
        duplicateLinkedinUrl: urlCount > 1,
      },
    };
  });

  return jsonResponse(
    {
      items,
      pagination: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminSubmissionDetail(
  request: Request,
  ctx: RequestContext,
  submissionId: string
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const sub = (
    await ctx.db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1)
  )[0];
  if (!sub) throw new NotFoundError("Submission not found.");

  const enrollment = (
    await ctx.db.select().from(enrollments).where(eq(enrollments.id, sub.enrollmentId)).limit(1)
  )[0]!;
  const challenge = await ensureDefaultChallengeRecord(ctx);
  const student = (
    await ctx.db.select().from(users).where(eq(users.id, enrollment.userId)).limit(1)
  )[0]!;
  const profile =
    (
      await ctx.db
        .select()
        .from(studentProfiles)
        .where(eq(studentProfiles.userId, student.id))
        .limit(1)
    )[0] ?? null;
  const goal =
    (
      await ctx.db
        .select()
        .from(personalGoals)
        .where(eq(personalGoals.enrollmentId, enrollment.id))
        .limit(1)
    )[0] ?? null;

  const tasks = await ctx.db
    .select()
    .from(submissionTasks)
    .where(eq(submissionTasks.submissionId, sub.id))
    .orderBy(asc(submissionTasks.sortOrder));

  const evidence = await ctx.db
    .select()
    .from(evidenceFiles)
    .where(and(eq(evidenceFiles.submissionId, sub.id), eq(evidenceFiles.uploadStatus, "attached")));

  const revisions = await ctx.db
    .select()
    .from(submissionRevisions)
    .where(eq(submissionRevisions.submissionId, sub.id))
    .orderBy(desc(submissionRevisions.version));

  const logs = await ctx.db
    .select()
    .from(verificationLogs)
    .where(
      and(eq(verificationLogs.targetType, "submission"), eq(verificationLogs.targetId, sub.id))
    )
    .orderBy(desc(verificationLogs.createdAt));

  // Compute suspicious submission indicators to assist human review (never auto-reject)
  const sameUrlSubs = await ctx.db
    .select({ id: submissions.id, enrollmentId: submissions.enrollmentId, dayNumber: submissions.dayNumber })
    .from(submissions)
    .where(eq(submissions.linkedinPostUrl, sub.linkedinPostUrl));

  const sameDescriptionSubs = await ctx.db
    .select({ id: submissions.id, dayNumber: submissions.dayNumber })
    .from(submissions)
    .where(
      and(
        eq(submissions.enrollmentId, enrollment.id),
        eq(submissions.activityDescription, sub.activityDescription)
      )
    );

  const declaredHashtags = JSON.parse(sub.declaredHashtagsJson) as string[];
  const missingRequiredHashtags = !hasAllRequiredHashtags(
    declaredHashtags,
    challenge.requiredHashtags
  );

  // Next pending submission ID for rapid reviewer navigation
  const nextPending = (
    await ctx.db
      .select({ id: submissions.id })
      .from(submissions)
      .where(eq(submissions.verificationStatus, "pending_review"))
      .orderBy(asc(submissions.submittedAt))
      .limit(5)
  ).find((r) => r.id !== sub.id)?.id ?? null;

  return jsonResponse(
    {
      challenge,
      submission: {
        ...sub,
        declaredHashtags,
        reviewChecklist: sub.reviewChecklistJson ? JSON.parse(sub.reviewChecklistJson) : null,
      },
      student: {
        id: student.id,
        fullName: student.fullName,
        email: student.email,
        avatarUrl: student.avatarUrl,
        department: profile?.department ?? null,
        division: profile?.division ?? null,
        muId: profile?.muId ?? null,
        linkedinUrl: profile?.linkedinUrl ?? null,
      },
      goal,
      tasks,
      evidence,
      revisions,
      verificationLogs: logs,
      suspiciousIndicators: {
        reusedLinkedinUrlSameParticipant: sameUrlSubs.some(
          (s) => s.id !== sub.id && s.enrollmentId === sub.enrollmentId
        ),
        sharedLinkedinUrlAcrossParticipants: sameUrlSubs.some(
          (s) => s.id !== sub.id && s.enrollmentId !== sub.enrollmentId
        ),
        repeatedActivityDescription: sameDescriptionSubs.some((s) => s.id !== sub.id),
        missingRequiredHashtags,
      },
      nextPendingSubmissionId: nextPending,
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminSubmissionDecision(
  request: Request,
  ctx: RequestContext,
  submissionId: string
): Promise<Response> {
  // Always re-verify current Turso admin role before executing privileged verification write
  const admin = await requireAdmin(request, ctx);

  const rawBody = await request.json().catch(() => null);
  const parsed = adminSubmissionDecisionSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid submission review payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const sub = (
    await ctx.db.select().from(submissions).where(eq(submissions.id, submissionId)).limit(1)
  )[0];
  if (!sub) throw new NotFoundError("Submission not found.");

  const enrollment = (
    await ctx.db.select().from(enrollments).where(eq(enrollments.id, sub.enrollmentId)).limit(1)
  )[0]!;

  const input = parsed.data;
  const nowIso = new Date(ctx.nowMs).toISOString();
  const checklistJson = JSON.stringify(input.checklist);

  await ctx.db.transaction(async (tx) => {
    const updated = await tx
      .update(submissions)
      .set({
        verificationStatus: input.decision,
        reviewerId: admin.id,
        reviewerRemarks: input.remarks || null,
        rejectionReason: input.decision === "rejected" ? input.rejectionReason || input.remarks : null,
        reviewChecklistJson: checklistJson,
        reviewedAt: nowIso,
        version: sub.version + 1,
      })
      .where(and(eq(submissions.id, sub.id), eq(submissions.version, input.version)));

    if (updated.rowsAffected === 0) {
      throw new ConflictError(
        "CONCURRENT_REVIEW",
        "This submission was reviewed or edited concurrently. Refresh and try again."
      );
    }

    await tx.insert(verificationLogs).values({
      id: crypto.randomUUID(),
      targetType: "submission",
      targetId: sub.id,
      enrollmentId: enrollment.id,
      reviewerId: admin.id,
      decision: input.decision,
      remarks: input.remarks || null,
      checklistJson,
      createdAt: nowIso,
    });
  });

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: `submission_${input.decision}`,
    resourceType: "submission",
    resourceId: sub.id,
    metadata: {
      dayNumber: sub.dayNumber,
      studentUserId: enrollment.userId,
      remarks: input.remarks,
    },
  });

  await createNotification(ctx, {
    userId: enrollment.userId,
    type: input.decision === "verified" ? "submission_verified" : "submission_rejected",
    title:
      input.decision === "verified"
        ? `Day ${sub.dayNumber} submission verified`
        : `Day ${sub.dayNumber} submission rejected`,
    message:
      input.decision === "verified"
        ? `Your Day ${sub.dayNumber} activity and µLearn task have been verified by µLearn SBC.`
        : `Your Day ${sub.dayNumber} submission was rejected: ${input.remarks}`,
    resourceType: "submission",
    resourceId: sub.id,
    dedupKey: `sub_decision:${sub.id}:v${sub.version + 1}`,
  });

  const refreshed = (
    await ctx.db.select().from(submissions).where(eq(submissions.id, sub.id)).limit(1)
  )[0]!;

  return jsonResponse({ submission: refreshed }, 200, ctx.requestId);
}

export async function handleAdminConsistency(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const { challenge, activeWindow, aggregates } = await buildParticipantAggregates(ctx);

  const buckets = {
    maintainingConsistency: aggregates.filter((a) => a.eligibilityStatus === "maintaining_consistency"),
    pendingOpenWindow: activeWindow
      ? aggregates.filter(
          (a) =>
            a.goalStatus === "approved" &&
            !a.submittedTodayOpenWindow &&
            a.eligibilityStatus !== "disqualified"
        )
      : [],
    confirmedMissedDays: aggregates.filter((a) => a.missedDays > 0),
    disqualified: aggregates.filter((a) => a.eligibilityStatus === "disqualified"),
    approachingCompletion: aggregates.filter(
      (a) =>
        a.eligibilityStatus === "maintaining_consistency" &&
        a.submittedDays >= Math.max(1, challenge.durationDays - 5)
    ),
  };

  return jsonResponse({ challenge, activeWindow, buckets }, 200, ctx.requestId);
}

export async function handleAdminEligibility(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const { challenge, aggregates } = await buildParticipantAggregates(ctx);

  const categories = {
    eligible: aggregates.filter((a) => a.eligibilityStatus === "eligible"),
    awaitingFinalVerification: aggregates.filter(
      (a) => a.eligibilityStatus === "pending_final_verification"
    ),
    disqualifiedMissedDays: aggregates.filter((a) => a.eligibilityStatus === "disqualified"),
    notEligibleRejected: aggregates.filter(
      (a) => a.eligibilityStatus === "not_eligible_rejected"
    ),
    incompleteParticipation: aggregates.filter(
      (a) =>
        a.eligibilityStatus === "not_started" ||
        a.eligibilityStatus === "goal_awaiting_approval" ||
        a.eligibilityStatus === "maintaining_consistency"
    ),
  };

  return jsonResponse({ challenge, categories }, 200, ctx.requestId);
}

export async function handleAdminReports(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const { challenge, schedule, aggregates } = await buildParticipantAggregates(ctx);
  const allSubs = await ctx.db.select().from(submissions);

  const departmentMap = new Map<
    string,
    { department: string; registered: number; goalApproved: number; consistent: number; eligible: number; disqualified: number }
  >();
  for (const a of aggregates) {
    const dept = a.department || "Unassigned";
    const row = departmentMap.get(dept) ?? {
      department: dept,
      registered: 0,
      goalApproved: 0,
      consistent: 0,
      eligible: 0,
      disqualified: 0,
    };
    row.registered += 1;
    if (a.goalStatus === "approved") row.goalApproved += 1;
    if (a.eligibilityStatus === "maintaining_consistency") row.consistent += 1;
    if (a.eligibilityStatus === "eligible") row.eligible += 1;
    if (a.eligibilityStatus === "disqualified") row.disqualified += 1;
    departmentMap.set(dept, row);
  }

  const dailyReport = schedule.map((d) => {
    const daySubs = allSubs.filter((s) => s.challengeDayId === d.id);
    const closed = ctx.nowMs >= Date.parse(d.effectiveCloseAt);
    const expectedActive = aggregates.filter((a) => a.goalStatus === "approved").length;
    return {
      dayNumber: d.dayNumber,
      activityDate: d.activityDate,
      submitted: daySubs.length,
      verified: daySubs.filter((s) => s.verificationStatus === "verified").length,
      pending: daySubs.filter((s) => s.verificationStatus === "pending_review").length,
      rejected: daySubs.filter((s) => s.verificationStatus === "rejected").length,
      missed: closed ? Math.max(0, expectedActive - daySubs.length) : 0,
    };
  });

  return jsonResponse(
    {
      challenge,
      reports: {
        registrationSummary: {
          totalOnboarded: aggregates.length,
          withGoals: aggregates.filter((a) => a.goalId !== null).length,
        },
        departmentParticipation: Array.from(departmentMap.values()),
        dailyActivity: dailyReport,
        goalApproval: {
          approved: aggregates.filter((a) => a.goalStatus === "approved").length,
          pendingReview: aggregates.filter((a) => a.goalStatus === "pending_review").length,
          rejected: aggregates.filter((a) => a.goalStatus === "rejected").length,
          notSubmitted: aggregates.filter((a) => a.goalStatus === null).length,
        },
        verificationSummary: {
          totalSubmissions: allSubs.length,
          verified: allSubs.filter((s) => s.verificationStatus === "verified").length,
          pendingReview: allSubs.filter((s) => s.verificationStatus === "pending_review").length,
          rejected: allSubs.filter((s) => s.verificationStatus === "rejected").length,
        },
        consistencySummary: {
          maintainingConsistency: aggregates.filter((a) => a.eligibilityStatus === "maintaining_consistency").length,
          disqualified: aggregates.filter((a) => a.eligibilityStatus === "disqualified").length,
          longestAverageStreak:
            aggregates.length > 0
              ? Math.round(
                  (aggregates.reduce((acc, a) => acc + a.longestStreak, 0) / aggregates.length) * 10
                ) / 10
              : 0,
        },
        missedSubmissionParticipants: aggregates.filter((a) => a.missedDays > 0),
        finalCompletion: aggregates.filter((a) => a.eligibilityStatus === "eligible"),
        ibsVisitEligibility: aggregates.filter((a) => a.eligibilityStatus === "eligible"),
      },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminExport(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "admin_export");

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") || "participants";
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(200, Math.max(10, Number(url.searchParams.get("pageSize") || 100)));

  const { aggregates, schedule } = await buildParticipantAggregates(ctx);

  let rows: Array<Record<string, string | number>> = [];
  let total = 0;

  if (scope === "submissions") {
    const allSubs = await ctx.db
      .select({
        submission: submissions,
        user: users,
        profile: studentProfiles,
        goal: personalGoals,
      })
      .from(submissions)
      .innerJoin(enrollments, eq(submissions.enrollmentId, enrollments.id))
      .innerJoin(users, eq(enrollments.userId, users.id))
      .leftJoin(studentProfiles, eq(users.id, studentProfiles.userId))
      .leftJoin(personalGoals, eq(enrollments.id, personalGoals.enrollmentId))
      .orderBy(asc(submissions.dayNumber), asc(submissions.submittedAt));

    total = allSubs.length;
    const slice = allSubs.slice((page - 1) * pageSize, page * pageSize);
    const subIds = slice.map((r) => r.submission.id);
    const taskRows =
      subIds.length > 0
        ? await ctx.db
            .select()
            .from(submissionTasks)
            .where(inArray(submissionTasks.submissionId, subIds))
        : [];
    const tasksBySub = new Map<string, typeof taskRows>();
    for (const t of taskRows) {
      const arr = tasksBySub.get(t.submissionId) ?? [];
      arr.push(t);
      tasksBySub.set(t.submissionId, arr);
    }

    const dayDateMap = new Map(schedule.map((d) => [d.id, d.activityDate]));
    rows = slice.map((r) => {
      const tasks = tasksBySub.get(r.submission.id) ?? [];
      const hashtags = JSON.parse(r.submission.declaredHashtagsJson) as string[];
      return {
        studentName: sanitizeSpreadsheetCell(r.user.fullName ?? ""),
        email: sanitizeSpreadsheetCell(r.user.email),
        department: sanitizeSpreadsheetCell(r.profile?.department ?? ""),
        division: sanitizeSpreadsheetCell(r.profile?.division ?? ""),
        muId: sanitizeSpreadsheetCell(r.profile?.muId ?? ""),
        linkedinProfile: sanitizeSpreadsheetCell(r.profile?.linkedinUrl ?? ""),
        personalGoal: sanitizeSpreadsheetCell(r.goal?.title ?? ""),
        dayNumber: r.submission.dayNumber,
        activityDate: dayDateMap.get(r.submission.challengeDayId) ?? "",
        activityDescription: sanitizeSpreadsheetCell(r.submission.activityDescription),
        linkedinPostUrl: sanitizeSpreadsheetCell(r.submission.linkedinPostUrl),
        declaredHashtags: sanitizeSpreadsheetCell(hashtags.join(" ")),
        mulearnTasks: sanitizeSpreadsheetCell(tasks.map((t) => t.title).join(" | ")),
        mulearnTaskLinks: sanitizeSpreadsheetCell(
          tasks.map((t) => t.taskUrl || "").filter(Boolean).join(" | ")
        ),
        verificationStatus: r.submission.verificationStatus,
        rejectionReason: sanitizeSpreadsheetCell(
          r.submission.rejectionReason ?? r.submission.reviewerRemarks ?? ""
        ),
        submittedAt: r.submission.submittedAt,
      };
    });
  } else {
    total = aggregates.length;
    const slice = aggregates.slice((page - 1) * pageSize, page * pageSize);
    rows = slice.map((p) => ({
      studentName: sanitizeSpreadsheetCell(p.fullName ?? ""),
      email: sanitizeSpreadsheetCell(p.email),
      department: sanitizeSpreadsheetCell(p.department ?? ""),
      division: sanitizeSpreadsheetCell(p.division ?? ""),
      muId: sanitizeSpreadsheetCell(p.muId ?? ""),
      linkedinProfile: sanitizeSpreadsheetCell(p.linkedinUrl ?? ""),
      personalGoal: sanitizeSpreadsheetCell(p.goalTitle ?? ""),
      goalStatus: p.goalStatus ?? "not_submitted",
      submittedDays: p.submittedDays,
      verifiedDays: p.verifiedDays,
      pendingReviewDays: p.pendingReviewDays,
      rejectedDays: p.rejectedDays,
      missedDays: p.missedDays,
      currentStreak: p.currentStreak,
      longestStreak: p.longestStreak,
      totalMulearnTasks: p.totalMulearnTasks,
      finalEligibility: p.eligibilityStatus,
      eligibilityReason: sanitizeSpreadsheetCell(p.eligibilityReason),
    }));
  }

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: "admin_export_requested",
    resourceType: "export",
    resourceId: scope,
    metadata: { page, pageSize, rowCount: rows.length },
  });

  return jsonResponse(
    {
      scope,
      rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminGetSettings(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const schedule = await getChallengeSchedule(ctx, challenge.id);
  const incidents = await ctx.db
    .select()
    .from(challengeIncidents)
    .where(eq(challengeIncidents.challengeId, challenge.id))
    .orderBy(desc(challengeIncidents.createdAt));

  return jsonResponse({ challenge, schedule, incidents }, 200, ctx.requestId);
}

export async function handleAdminPatchSettings(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);

  const rawBody = await request.json().catch(() => null);
  const parsed = adminSettingsUpdateSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid programme settings payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const input = parsed.data;
  const rulesLocked = Boolean(
    challenge.rulesLockedAt ||
      ["active", "verification", "completed", "archived"].includes(challenge.status)
  );

  // Prevent silently mutating critical programme policy once the challenge has started
  if (
    rulesLocked &&
    (input.activityStartDate !== undefined || input.durationDays !== undefined)
  ) {
    throw new BusinessRuleError(
      "RULES_LOCKED",
      "Activity start date and challenge duration are locked once the challenge is active."
    );
  }

  const nextStartDate =
    input.activityStartDate !== undefined ? input.activityStartDate : challenge.activityStartDate;
  const nextDuration = input.durationDays ?? challenge.durationDays;
  const nextStatus = input.status ?? challenge.status;
  const shouldLockRules =
    !challenge.rulesLockedAt &&
    ["active", "verification", "completed"].includes(nextStatus);

  const nextConfig = input.config
    ? { ...challenge.config, ...input.config }
    : challenge.config;

  const nowIso = new Date(ctx.nowMs).toISOString();
  let nextEndDate = challenge.activityEndDate;
  if (nextStartDate) {
    await syncChallengeScheduleDays(
      ctx,
      challenge.id,
      nextStartDate,
      nextDuration,
      challenge.timezone
    );
    const updatedSchedule = await getChallengeSchedule(ctx, challenge.id);
    nextEndDate = updatedSchedule[updatedSchedule.length - 1]?.activityDate ?? null;
  }

  await ctx.db
    .update(challenges)
    .set({
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.description !== undefined ? { description: input.description } : {}),
      activityStartDate: nextStartDate,
      activityEndDate: nextEndDate,
      durationDays: nextDuration,
      ...(input.registrationOpenAt !== undefined
        ? { registrationOpenAt: input.registrationOpenAt }
        : {}),
      ...(input.registrationCloseAt !== undefined
        ? { registrationCloseAt: input.registrationCloseAt }
        : {}),
      status: nextStatus,
      ...(input.requiredHashtags !== undefined
        ? { requiredHashtagsJson: JSON.stringify(input.requiredHashtags) }
        : {}),
      configJson: JSON.stringify(nextConfig),
      ...(shouldLockRules ? { rulesLockedAt: nowIso } : {}),
      updatedAt: nowIso,
    })
    .where(eq(challenges.id, challenge.id));

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: "challenge_settings_updated",
    resourceType: "challenge",
    resourceId: challenge.id,
    metadata: { status: nextStatus, activityStartDate: nextStartDate, durationDays: nextDuration },
  });

  const refreshed = await ensureDefaultChallengeRecord(ctx);
  const schedule = await getChallengeSchedule(ctx, challenge.id);
  return jsonResponse({ challenge: refreshed, schedule }, 200, ctx.requestId);
}

export async function handleAdminCreateIncident(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  const rawBody = await request.json().catch(() => null);
  const parsed = adminIncidentSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid incident payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const challenge = await ensureDefaultChallengeRecord(ctx);
  const input = parsed.data;
  const incidentId = crypto.randomUUID();
  const nowIso = new Date(ctx.nowMs).toISOString();

  await ctx.db.insert(challengeIncidents).values({
    id: incidentId,
    challengeId: challenge.id,
    challengeDayId: input.challengeDayId ?? null,
    title: input.title,
    description: input.description,
    incidentStartAt: input.incidentStartAt,
    incidentEndAt: input.incidentEndAt,
    extendedCloseAt: input.extendedCloseAt ?? null,
    status: input.extendedCloseAt ? "approved_extension" : "recorded",
    approvedBy: admin.id,
    createdAt: nowIso,
  });

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: "challenge_incident_recorded",
    resourceType: "challenge_incident",
    resourceId: incidentId,
    metadata: { title: input.title, extendedCloseAt: input.extendedCloseAt ?? null },
  });

  return jsonResponse({ ok: true, id: incidentId }, 201, ctx.requestId);
}

export async function handleAdminAuditLogs(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  await enforceUserRateLimit(ctx, admin.id, "read");

  const url = new URL(request.url);
  const page = Math.max(1, Number(url.searchParams.get("page") || 1));
  const pageSize = Math.min(50, Math.max(10, Number(url.searchParams.get("pageSize") || 30)));

  const rows = await ctx.db
    .select({
      log: auditLogs,
      actorName: users.fullName,
      actorEmail: users.email,
    })
    .from(auditLogs)
    .leftJoin(users, eq(auditLogs.actorUserId, users.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(pageSize)
    .offset((page - 1) * pageSize);

  const total = (
    await ctx.db.select({ count: sql<number>`count(*)` }).from(auditLogs)
  )[0]?.count ?? 0;

  return jsonResponse(
    {
      items: rows.map((r) => ({
        ...r.log,
        actorName: r.actorName,
        actorEmail: r.actorEmail,
      })),
      pagination: {
        page,
        pageSize,
        total: Number(total),
        totalPages: Math.max(1, Math.ceil(Number(total) / pageSize)),
      },
    },
    200,
    ctx.requestId
  );
}

export async function handleAdminAnnouncements(
  request: Request,
  ctx: RequestContext
): Promise<Response> {
  const admin = await requireAdmin(request, ctx);
  const challenge = await ensureDefaultChallengeRecord(ctx);

  if (request.method === "GET") {
    await enforceUserRateLimit(ctx, admin.id, "read");
    const list = await ctx.db
      .select()
      .from(announcements)
      .where(eq(announcements.challengeId, challenge.id))
      .orderBy(desc(announcements.createdAt))
      .limit(50);
    return jsonResponse({ announcements: list }, 200, ctx.requestId);
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = adminAnnouncementSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid announcement payload.", {
      issues: parsed.error.flatten().fieldErrors,
    });
  }

  const input = parsed.data;
  const nowIso = new Date(ctx.nowMs).toISOString();
  const announcementId = crypto.randomUUID();

  await ctx.db.insert(announcements).values({
    id: announcementId,
    challengeId: challenge.id,
    authorId: admin.id,
    title: input.title,
    body: input.body,
    priority: input.priority,
    isPublished: input.publish ? 1 : 0,
    publishedAt: input.publish ? nowIso : null,
    createdAt: nowIso,
  });

  if (input.publish) {
    const enrolled = await ctx.db
      .select({ userId: enrollments.userId })
      .from(enrollments)
      .where(eq(enrollments.challengeId, challenge.id));

    for (const e of enrolled) {
      await createNotification(ctx, {
        userId: e.userId,
        type: "announcement",
        title: input.title,
        message: input.body.slice(0, 280),
        resourceType: "announcement",
        resourceId: announcementId,
        dedupKey: `announcement:${announcementId}`,
      });
    }
  }

  await writeAuditLog(ctx, {
    actorUserId: admin.id,
    action: "announcement_created",
    resourceType: "announcement",
    resourceId: announcementId,
    metadata: { title: input.title, priority: input.priority, publish: input.publish },
  });

  return jsonResponse({ ok: true, id: announcementId }, 201, ctx.requestId);
}
