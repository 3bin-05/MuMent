import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import {
  BadRequestError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "../worker/lib/errors";
import { requireActiveReviewer, requireVerifiedAdminCaller } from "./auth";
import { getFirebaseAdminDb } from "./firebase-admin";
import type { SubmissionVerificationStatus } from "../shared/types/domain";

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return null;
}

const DEFAULT_CHECKLIST = {
  relatesToGoal: true,
  linkedinMatchesActivity: true,
  linkedinBelongsToParticipant: true,
  requiredHashtagsPresent: true,
  mulearnTaskReported: true,
  mulearnTaskVerified: true,
  evidenceRelevant: true,
  appearsGenuine: true,
};

const reviewSubmissionSchema = z
  .object({
    submissionId: z.string().trim().min(3).max(160),
    decision: z.enum(["verified", "rejected"]),
    remarks: z.string().trim().max(1000).optional().default(""),
    rejectionReason: z.string().trim().max(300).optional().default(""),
    checklist: z
      .object({
        relatesToGoal: z.boolean(),
        linkedinMatchesActivity: z.boolean(),
        linkedinBelongsToParticipant: z.boolean(),
        requiredHashtagsPresent: z.boolean(),
        mulearnTaskReported: z.boolean(),
        mulearnTaskVerified: z.boolean(),
        evidenceRelevant: z.boolean(),
        appearsGenuine: z.boolean(),
      })
      .optional(),
    version: z.number().int().positive(),
    override: z.boolean().optional().default(false),
    overrideReason: z.string().trim().max(500).optional().default(""),
  })
  .strict()
  .refine((d) => d.decision !== "rejected" || d.remarks.trim().length >= 5, {
    message: "Please provide a meaningful rejection reason (at least 5 characters).",
    path: ["remarks"],
  })
  .refine((d) => !d.override || d.overrideReason.trim().length >= 5, {
    message: "An administrative override reason (at least 5 characters) is required.",
    path: ["overrideReason"],
  });

const reviewGoalSchema = z
  .object({
    goalId: z.string().trim().min(3).max(160),
    decision: z.enum(["approved", "rejected"]),
    remarks: z.string().trim().max(1000).optional().default(""),
    version: z.number().int().positive(),
    override: z.boolean().optional().default(false),
    overrideReason: z.string().trim().max(500).optional().default(""),
  })
  .strict()
  .refine((d) => d.decision !== "rejected" || d.remarks.trim().length >= 5, {
    message: "Please provide a meaningful rejection reason (at least 5 characters).",
    path: ["remarks"],
  })
  .refine((d) => !d.override || d.overrideReason.trim().length >= 5, {
    message: "An administrative override reason (at least 5 characters) is required.",
    path: ["overrideReason"],
  });

function computeCountersFromMaps(
  dayStatuses: Record<string, SubmissionVerificationStatus>,
  dayTaskCounts: Record<string, number>
) {
  let submittedDays = 0;
  let verifiedDays = 0;
  let pendingReviewDays = 0;
  let rejectedDays = 0;
  let totalMulearnTasks = 0;
  for (const [k, st] of Object.entries(dayStatuses)) {
    submittedDays++;
    if (st === "verified") verifiedDays++;
    else if (st === "pending_review") pendingReviewDays++;
    else if (st === "rejected") rejectedDays++;
    totalMulearnTasks += Math.max(0, Number(dayTaskCounts[k] ?? 0));
  }
  return { submittedDays, verifiedDays, pendingReviewDays, rejectedDays, totalMulearnTasks };
}

/**
 * POST /api/reviews/submission
 * Atomic, concurrency-safe submission review for assigned active mentors or administrators.
 */
export async function handleReviewSubmission(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const { isAdmin, isMentor } = await requireActiveReviewer(caller, env);

  const rawBody = await request.json().catch(() => null);
  const parsed = reviewSubmissionSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid review payload.",
      { issues: parsed.error.flatten().fieldErrors }
    );
  }

  const input = parsed.data;
  if (input.override && !isAdmin) {
    throw new ForbiddenError(
      "OVERRIDE_FORBIDDEN",
      "Only administrators can override an existing review decision."
    );
  }

  const db = getFirebaseAdminDb(env);
  const subRef = db.collection("submissions").doc(input.submissionId);

  let conflictLatest: Record<string, unknown> | null = null;
  let resultPayload: Record<string, unknown> | null = null;

  await db.runTransaction(async (tx) => {
    const subSnap = await tx.get(subRef);
    if (!subSnap.exists) {
      throw new NotFoundError("Submission not found.");
    }
    const sub = (subSnap.data() ?? {}) as Record<string, unknown>;
    const studentUid = String(sub["uid"] ?? "");
    const assignedMentorId =
      typeof sub["assignedMentorId"] === "string" ? sub["assignedMentorId"] : null;

    // Never allow self-review
    if (studentUid === caller.uid) {
      throw new ForbiddenError("SELF_REVIEW_FORBIDDEN", "You cannot review your own submission.");
    }

    // Mentors may review ONLY their currently assigned students
    if (isMentor && assignedMentorId !== caller.uid) {
      throw new ForbiddenError(
        "NOT_ASSIGNED_MENTOR",
        "You can only review submissions belonging to your assigned students."
      );
    }

    const previousStatus = String(sub["status"] ?? "pending_review") as SubmissionVerificationStatus;
    const currentVersion = Number(sub["version"] ?? 1);

    // Prevent double reviews / conflicting decisions across concurrent reviewers
    if (
      !input.override &&
      (currentVersion !== input.version ||
        (previousStatus !== "pending_review" && previousStatus !== input.decision))
    ) {
      conflictLatest = {
        id: subSnap.id,
        status: previousStatus,
        version: currentVersion,
        reviewedBy: sub["reviewedBy"] ?? sub["reviewerUid"] ?? null,
        reviewedByRole: sub["reviewedByRole"] ?? null,
        reviewerRemarks: sub["reviewerRemarks"] ?? null,
        reviewedAt: toIsoOrNull(sub["reviewedAt"]),
      };
      return;
    }

    if (!input.override && previousStatus === input.decision) {
      // Idempotent retry on identical state transition
      resultPayload = {
        id: subSnap.id,
        status: previousStatus,
        version: currentVersion,
        idempotent: true,
      };
      return;
    }

    const enrollmentId = String(sub["enrollmentId"] ?? "");
    const dayNumber = Number(sub["dayNumber"] ?? 0);
    const dayId =
      typeof sub["dayId"] === "string" && sub["dayId"].trim()
        ? sub["dayId"].trim()
        : `day_${String(dayNumber).padStart(2, "0")}`;
    const challengeId = String(sub["challengeId"] ?? "audere-26");
    const tasksCount = Array.isArray(sub["muLearnTasks"]) ? sub["muLearnTasks"].length : 0;

    const progressRef = db.collection("progress").doc(enrollmentId);
    const progressSnap = await tx.get(progressRef);
    const mentorRef = assignedMentorId ? db.collection("mentors").doc(assignedMentorId) : null;
    const mentorSnap = mentorRef ? await tx.get(mentorRef) : null;
    const reviewerMentorRef = isMentor ? db.collection("mentors").doc(caller.uid) : null;
    const reviewerMentorSnap =
      reviewerMentorRef && reviewerMentorRef.path !== mentorRef?.path
        ? await tx.get(reviewerMentorRef)
        : null;

    const nextVersion = currentVersion + 1;
    const effectiveRemarks =
      input.override && input.overrideReason
        ? `${input.remarks ? `${input.remarks}\n` : ""}[Admin override: ${input.overrideReason}]`
        : input.remarks || null;

    const checklist = input.checklist ?? (input.decision === "verified" ? DEFAULT_CHECKLIST : null);

    tx.update(subRef, {
      status: input.decision,
      reviewerUid: caller.uid,
      reviewedBy: caller.uid,
      reviewedByRole: caller.role,
      reviewerRemarks: effectiveRemarks,
      reviewRemarks: effectiveRemarks,
      rejectionReason: input.decision === "rejected" ? input.rejectionReason || input.remarks : null,
      reviewChecklist: checklist,
      reviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      version: nextVersion,
    });

    // Atomically update compact student progress summary doc (keyed by dayId, matching frontend)
    const existingProgress = (progressSnap.data() ?? {}) as Record<string, unknown>;
    const dayStatuses: Record<string, SubmissionVerificationStatus> = {
      ...((existingProgress["dayStatuses"] as Record<string, SubmissionVerificationStatus>) ?? {}),
      [dayId]: input.decision,
    };
    const dayTaskCounts: Record<string, number> = {
      ...((existingProgress["dayTaskCounts"] as Record<string, number>) ?? {}),
      [dayId]: tasksCount,
    };
    const counters = computeCountersFromMaps(dayStatuses, dayTaskCounts);

    tx.set(
      progressRef,
      {
        uid: studentUid,
        enrollmentId,
        challengeId,
        dayStatuses,
        dayTaskCounts,
        ...counters,
        lastSubmissionAt: sub["submittedAt"] ?? FieldValue.serverTimestamp(),
        schemaVersion: 1,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    // Update assigned mentor's pending counter when leaving pending_review
    if (mentorRef && mentorSnap?.exists && previousStatus === "pending_review") {
      const md = (mentorSnap.data() ?? {}) as Record<string, unknown>;
      tx.update(mentorRef, {
        pendingSubmissionCount: Math.max(0, Number(md["pendingSubmissionCount"] ?? 0) - 1),
        ...(caller.uid === assignedMentorId
          ? {
              totalApprovedReviews: FieldValue.increment(input.decision === "verified" ? 1 : 0),
              totalRejectedReviews: FieldValue.increment(input.decision === "rejected" ? 1 : 0),
            }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (mentorRef && mentorSnap?.exists && caller.uid === assignedMentorId && input.override) {
      tx.update(mentorRef, {
        totalApprovedReviews: FieldValue.increment(input.decision === "verified" ? 1 : 0),
        totalRejectedReviews: FieldValue.increment(input.decision === "rejected" ? 1 : 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (reviewerMentorRef && reviewerMentorSnap?.exists && isMentor) {
      tx.update(reviewerMentorRef, {
        totalApprovedReviews: FieldValue.increment(input.decision === "verified" ? 1 : 0),
        totalRejectedReviews: FieldValue.increment(input.decision === "rejected" ? 1 : 0),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    // Write immutable verificationLog
    const reviewLogRef = db.collection("verificationLogs").doc();
    tx.set(reviewLogRef, {
      id: reviewLogRef.id,
      reviewType: "submission",
      resourceType: "submission",
      resourceId: input.submissionId,
      studentUid,
      reviewerUid: caller.uid,
      reviewerRole: caller.role,
      previousStatus,
      newStatus: input.decision,
      remarks: effectiveRemarks,
      override: input.override,
      overrideReason: input.override ? input.overrideReason : null,
      createdAt: FieldValue.serverTimestamp(),
    });

    // Write immutable auditLog
    const auditRef = db.collection("auditLogs").doc();
    tx.set(auditRef, {
      id: auditRef.id,
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: input.override
        ? `submission_override_${input.decision}`
        : `submission_${input.decision}`,
      resourceType: "submission",
      resourceId: input.submissionId,
      metadata: {
        studentUid,
        dayNumber,
        previousStatus,
        newStatus: input.decision,
        override: input.override,
        overrideReason: input.override ? input.overrideReason : null,
      },
      createdAt: FieldValue.serverTimestamp(),
    });

    // Student notification (deterministic per version to prevent duplicate alerts)
    const notifRef = db
      .collection("notifications")
      .doc(studentUid)
      .collection("items")
      .doc(`sub_review_${input.submissionId}_v${nextVersion}`);

    tx.set(notifRef, {
      type: input.decision === "verified" ? "submission_verified" : "submission_rejected",
      title:
        input.decision === "verified"
          ? `Day ${dayNumber} submission verified`
          : `Day ${dayNumber} submission rejected`,
      message:
        input.decision === "verified"
          ? `Your Day ${dayNumber} activity has been verified${isMentor ? " by your mentor" : " by µLearn SBC"}.`
          : `Your Day ${dayNumber} activity was rejected: ${input.remarks}`,
      resourceType: "submission",
      resourceId: input.submissionId,
      isRead: false,
      readAt: null,
      createdAt: FieldValue.serverTimestamp(),
    });

    resultPayload = {
      id: input.submissionId,
      status: input.decision,
      version: nextVersion,
      reviewedBy: caller.uid,
      reviewedByRole: caller.role,
      reviewerRemarks: effectiveRemarks,
      reviewedAt: new Date().toISOString(),
    };
  });

  if (conflictLatest) {
    return jsonResponse(
      {
        error: {
          code: "REVIEW_CONFLICT",
          message:
            "This submission has already been reviewed. The latest review status has been loaded.",
        },
        latest: conflictLatest,
      },
      409,
      requestId
    );
  }

  return jsonResponse({ ok: true, submission: resultPayload }, 200, requestId);
}

/**
 * POST /api/reviews/goal
 * Atomic, concurrency-safe personal goal review for assigned active mentors or administrators.
 * Mentor approval writes the exact same `verificationStatus: "approved"` state as admin approval.
 */
export async function handleReviewGoal(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const { isAdmin, isMentor } = await requireActiveReviewer(caller, env);

  const rawBody = await request.json().catch(() => null);
  const parsed = reviewGoalSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid personal goal review payload.",
      { issues: parsed.error.flatten().fieldErrors }
    );
  }

  const input = parsed.data;
  if (input.override && !isAdmin) {
    throw new ForbiddenError(
      "OVERRIDE_FORBIDDEN",
      "Only administrators can override an existing goal decision."
    );
  }

  const db = getFirebaseAdminDb(env);
  const goalRef = db.collection("personalGoals").doc(input.goalId);

  let conflictLatest: Record<string, unknown> | null = null;
  let resultPayload: Record<string, unknown> | null = null;

  await db.runTransaction(async (tx) => {
    const goalSnap = await tx.get(goalRef);
    if (!goalSnap.exists) {
      throw new NotFoundError("Personal goal not found.");
    }
    const goal = (goalSnap.data() ?? {}) as Record<string, unknown>;
    const studentUid = String(goal["uid"] ?? "");
    const assignedMentorId =
      typeof goal["assignedMentorId"] === "string" ? goal["assignedMentorId"] : null;

    if (studentUid === caller.uid) {
      throw new ForbiddenError(
        "SELF_REVIEW_FORBIDDEN",
        "You cannot approve or reject your own personal goal."
      );
    }

    if (isMentor && assignedMentorId !== caller.uid) {
      throw new ForbiddenError(
        "NOT_ASSIGNED_MENTOR",
        "You can only review personal goals belonging to your assigned students."
      );
    }

    const previousStatus = String(goal["verificationStatus"] ?? "pending_review");
    const currentVersion = Number(goal["version"] ?? 1);

    if (
      !input.override &&
      (currentVersion !== input.version ||
        (previousStatus !== "pending_review" && previousStatus !== input.decision))
    ) {
      conflictLatest = {
        id: goalSnap.id,
        verificationStatus: previousStatus,
        version: currentVersion,
        reviewedBy: goal["reviewedBy"] ?? goal["reviewerUid"] ?? null,
        reviewedByRole: goal["reviewedByRole"] ?? null,
        reviewerRemarks: goal["reviewerRemarks"] ?? null,
        reviewedAt: toIsoOrNull(goal["reviewedAt"]),
      };
      return;
    }

    if (!input.override && previousStatus === input.decision) {
      resultPayload = {
        id: goalSnap.id,
        verificationStatus: previousStatus,
        version: currentVersion,
        idempotent: true,
      };
      return;
    }

    const enrollmentId = String(goal["enrollmentId"] ?? input.goalId);
    const challengeId = String(goal["challengeId"] ?? "audere-26");
    const progressRef = db.collection("progress").doc(enrollmentId);
    const mentorRef = assignedMentorId ? db.collection("mentors").doc(assignedMentorId) : null;
    const [progressSnap, mentorSnap] = await Promise.all([
      tx.get(progressRef),
      mentorRef ? tx.get(mentorRef) : Promise.resolve(null),
    ]);
    const nextVersion = currentVersion + 1;
    const effectiveRemarks =
      input.override && input.overrideReason
        ? `${input.remarks ? `${input.remarks}\n` : ""}[Admin override: ${input.overrideReason}]`
        : input.remarks || null;

    tx.update(goalRef, {
      verificationStatus: input.decision,
      reviewerUid: caller.uid,
      reviewedBy: caller.uid,
      reviewedByRole: caller.role,
      reviewerRemarks: effectiveRemarks,
      reviewRemarks: effectiveRemarks,
      approvedAt: input.decision === "approved" ? FieldValue.serverTimestamp() : null,
      reviewedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      version: nextVersion,
    });

    // Keep compact student progress summary in sync immediately for both mentor & admin reviews
    if (progressSnap.exists) {
      tx.update(progressRef, {
        goalStatus: input.decision,
        goalTitle: String(goal["title"] ?? ""),
        goalCategory: String(goal["category"] ?? ""),
        lastReviewedAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      tx.set(progressRef, {
        uid: studentUid,
        challengeId,
        enrollmentId,
        goalStatus: input.decision,
        goalTitle: String(goal["title"] ?? ""),
        goalCategory: String(goal["category"] ?? ""),
        submittedDays: 0,
        verifiedDays: 0,
        pendingReviewDays: 0,
        rejectedDays: 0,
        totalMulearnTasks: 0,
        dayStatuses: {},
        dayTaskCounts: {},
        lastSubmittedAt: null,
        lastReviewedAt: FieldValue.serverTimestamp(),
        schemaVersion: 1,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    if (mentorRef && mentorSnap?.exists && previousStatus === "pending_review") {
      const md = (mentorSnap.data() ?? {}) as Record<string, unknown>;
      tx.update(mentorRef, {
        pendingGoalCount: Math.max(0, Number(md["pendingGoalCount"] ?? 0) - 1),
        ...(caller.uid === assignedMentorId
          ? {
              totalApprovedReviews: FieldValue.increment(input.decision === "approved" ? 1 : 0),
              totalRejectedReviews: FieldValue.increment(input.decision === "rejected" ? 1 : 0),
            }
          : {}),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const reviewLogRef = db.collection("verificationLogs").doc();
    tx.set(reviewLogRef, {
      id: reviewLogRef.id,
      reviewType: "personal_goal",
      resourceType: "personal_goal",
      resourceId: input.goalId,
      studentUid,
      reviewerUid: caller.uid,
      reviewerRole: caller.role,
      previousStatus,
      newStatus: input.decision,
      remarks: effectiveRemarks,
      override: input.override,
      overrideReason: input.override ? input.overrideReason : null,
      createdAt: FieldValue.serverTimestamp(),
    });

    const auditRef = db.collection("auditLogs").doc();
    tx.set(auditRef, {
      id: auditRef.id,
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: input.override ? `goal_override_${input.decision}` : `goal_${input.decision}`,
      resourceType: "personal_goal",
      resourceId: input.goalId,
      metadata: {
        studentUid,
        previousStatus,
        newStatus: input.decision,
        override: input.override,
        overrideReason: input.override ? input.overrideReason : null,
      },
      createdAt: FieldValue.serverTimestamp(),
    });

    const notifRef = db
      .collection("notifications")
      .doc(studentUid)
      .collection("items")
      .doc(`goal_review_${input.goalId}_v${nextVersion}`);

    tx.set(notifRef, {
      type: input.decision === "approved" ? "goal_approved" : "goal_rejected",
      title:
        input.decision === "approved"
          ? "Personal goal approved!"
          : "Personal goal revision requested",
      message:
        input.decision === "approved"
          ? `Your 30-day goal "${String(goal["title"] ?? "")}" has been approved. Daily submissions unlock during active windows.`
          : `Revision requested for "${String(goal["title"] ?? "")}": ${input.remarks}`,
      resourceType: "personal_goal",
      resourceId: input.goalId,
      isRead: false,
      readAt: null,
      createdAt: FieldValue.serverTimestamp(),
    });

    resultPayload = {
      id: input.goalId,
      verificationStatus: input.decision,
      version: nextVersion,
      reviewedBy: caller.uid,
      reviewedByRole: caller.role,
      reviewerRemarks: effectiveRemarks,
      reviewedAt: new Date().toISOString(),
    };
  });

  if (conflictLatest) {
    return jsonResponse(
      {
        error: {
          code: "REVIEW_CONFLICT",
          message:
            "This personal goal has already been reviewed. The latest review status has been loaded.",
        },
        latest: conflictLatest,
      },
      409,
      requestId
    );
  }

  return jsonResponse({ ok: true, goal: resultPayload }, 200, requestId);
}

/**
 * GET /api/mentor/summary
 * Single-document summary read for sidebar badge and segmented tab counts.
 */
export async function handleMentorSummary(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  await requireActiveReviewer(caller, env);
  const db = getFirebaseAdminDb(env);

  const mentorSnap = await db.collection("mentors").doc(caller.uid).get();
  if (!mentorSnap.exists) {
    return jsonResponse(
      {
        pendingSubmissionCount: 0,
        pendingGoalCount: 0,
        assignedStudentCount: 0,
        totalApprovedReviews: 0,
        totalRejectedReviews: 0,
        isActive: caller.role === "admin",
        availableForAssignment: false,
      },
      200,
      requestId
    );
  }

  const d = (mentorSnap.data() ?? {}) as Record<string, unknown>;
  return jsonResponse(
    {
      pendingSubmissionCount: Math.max(0, Number(d["pendingSubmissionCount"] ?? 0)),
      pendingGoalCount: Math.max(0, Number(d["pendingGoalCount"] ?? 0)),
      assignedStudentCount: Math.max(0, Number(d["assignedStudentCount"] ?? 0)),
      totalApprovedReviews: Math.max(0, Number(d["totalApprovedReviews"] ?? 0)),
      totalRejectedReviews: Math.max(0, Number(d["totalRejectedReviews"] ?? 0)),
      isActive: d["isActive"] === true,
      availableForAssignment: d["availableForAssignment"] === true,
    },
    200,
    requestId
  );
}

function isMissingIndexError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = "code" in err ? (err as { code?: unknown }).code : undefined;
  const msg = "message" in err ? String((err as { message?: unknown }).message) : "";
  return code === 9 || code === "failed-precondition" || /requires an index/i.test(msg);
}

/**
 * GET /api/mentor/queue?type=submissions|goals&status=pending_review|approved|verified|rejected&sort=oldest|newest&search=...&day=...&limit=20&cursor=...
 * Strictly scoped to `assignedMentorId == caller.uid` — never scans all submissions.
 * Falls back cleanly to in-memory sort over the scoped query if composite index is still building.
 */
export async function handleMentorQueue(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  await requireActiveReviewer(caller, env);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "goals" ? "goals" : "submissions";
  const rawStatus = url.searchParams.get("status") || "pending_review";
  const sortDir = url.searchParams.get("sort") === "newest" ? "desc" : "asc";
  const search = (url.searchParams.get("search") || "").trim().toLowerCase();
  const dayFilterRaw = url.searchParams.get("day");
  const dayFilter = dayFilterRaw ? Number(dayFilterRaw) : null;
  const pageSize = Math.min(50, Math.max(5, Number(url.searchParams.get("limit") || 20)));
  const cursorId = (url.searchParams.get("cursor") || "").trim();

  const db = getFirebaseAdminDb(env);

  if (type === "goals") {
    const status =
      rawStatus === "approved" || rawStatus === "verified"
        ? "approved"
        : rawStatus === "rejected"
          ? "rejected"
          : "pending_review";

    let rawDocs;
    let usedIndexFallback = false;
    try {
      let q = db
        .collection("personalGoals")
        .where("assignedMentorId", "==", caller.uid)
        .where("verificationStatus", "==", status)
        .orderBy("updatedAt", sortDir);

      if (cursorId) {
        const cSnap = await db.collection("personalGoals").doc(cursorId).get();
        if (cSnap.exists) q = q.startAfter(cSnap);
      }

      const snap = await q.limit(search ? 100 : pageSize + 1).get();
      rawDocs = snap.docs;
    } catch (err) {
      if (!isMissingIndexError(err)) throw err;
      usedIndexFallback = true;
      const snap = await db
        .collection("personalGoals")
        .where("assignedMentorId", "==", caller.uid)
        .where("verificationStatus", "==", status)
        .limit(100)
        .get();
      rawDocs = snap.docs;
    }

    let docs = rawDocs.map((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      return {
        id: d.id,
        type: "goal" as const,
        studentUid: String(data["uid"] ?? ""),
        studentName: String(data["studentName"] ?? "Student"),
        studentMuId: typeof data["studentMuId"] === "string" ? data["studentMuId"] : null,
        studentDepartment:
          typeof data["studentDepartment"] === "string" ? data["studentDepartment"] : null,
        title: String(data["title"] ?? "Personal goal"),
        category: String(data["category"] ?? ""),
        description: String(data["description"] ?? ""),
        expectedOutcome: String(data["expectedOutcome"] ?? ""),
        status: String(data["verificationStatus"] ?? "pending_review"),
        reviewerRemarks:
          typeof data["reviewerRemarks"] === "string" ? data["reviewerRemarks"] : null,
        reviewedBy: typeof data["reviewedBy"] === "string" ? data["reviewedBy"] : null,
        reviewedByRole:
          typeof data["reviewedByRole"] === "string" ? data["reviewedByRole"] : null,
        version: Number(data["version"] ?? 1),
        timestamp: toIso(data["updatedAt"] ?? data["createdAt"]),
        reviewedAt: toIsoOrNull(data["reviewedAt"]),
      };
    });

    if (usedIndexFallback) {
      docs.sort((a, b) =>
        sortDir === "desc"
          ? Date.parse(b.timestamp) - Date.parse(a.timestamp)
          : Date.parse(a.timestamp) - Date.parse(b.timestamp)
      );
    }

    if (search) {
      docs = docs.filter(
        (item) =>
          item.studentName.toLowerCase().includes(search) ||
          (item.studentMuId ?? "").toLowerCase().includes(search) ||
          item.title.toLowerCase().includes(search)
      );
    }

    const hasMore = docs.length > pageSize;
    const items = docs.slice(0, pageSize);
    const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

    return jsonResponse({ type: "goals", status, items, hasMore, nextCursor }, 200, requestId);
  }

  // Submissions queue
  const status =
    rawStatus === "verified" || rawStatus === "approved"
      ? "verified"
      : rawStatus === "rejected"
        ? "rejected"
        : "pending_review";

  let rawDocs;
  let usedIndexFallback = false;
  try {
    let q = db
      .collection("submissions")
      .where("assignedMentorId", "==", caller.uid)
      .where("status", "==", status);

    if (dayFilter && Number.isFinite(dayFilter) && dayFilter > 0) {
      q = q.where("dayNumber", "==", dayFilter);
    }

    q = q.orderBy("submittedAt", sortDir);

    if (cursorId) {
      const cSnap = await db.collection("submissions").doc(cursorId).get();
      if (cSnap.exists) q = q.startAfter(cSnap);
    }

    const snap = await q.limit(search ? 100 : pageSize + 1).get();
    rawDocs = snap.docs;
  } catch (err) {
    if (!isMissingIndexError(err)) throw err;
    usedIndexFallback = true;
    const snap = await db
      .collection("submissions")
      .where("assignedMentorId", "==", caller.uid)
      .where("status", "==", status)
      .limit(100)
      .get();
    rawDocs = snap.docs;
  }

  let docs = rawDocs.map((d) => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    const rawTasks = Array.isArray(data["muLearnTasks"]) ? data["muLearnTasks"] : [];
    const rawAttachments = Array.isArray(data["attachments"]) ? data["attachments"] : [];
    return {
      id: d.id,
      type: "submission" as const,
      studentUid: String(data["uid"] ?? ""),
      enrollmentId: String(data["enrollmentId"] ?? ""),
      studentName: String(data["studentName"] ?? "Student"),
      studentMuId: typeof data["studentMuId"] === "string" ? data["studentMuId"] : null,
      studentDepartment:
        typeof data["studentDepartment"] === "string" ? data["studentDepartment"] : null,
      dayNumber: Number(data["dayNumber"] ?? 0),
      activityDate: String(data["activityDate"] ?? ""),
      activityDescription: String(data["activityDescription"] ?? ""),
      linkedinPostUrl: String(data["linkedinPostUrl"] ?? ""),
      declaredHashtags: Array.isArray(data["hashtags"]) ? data["hashtags"].map(String) : [],
      taskHashtag: typeof data["taskHashtag"] === "string" ? data["taskHashtag"] : null,
      muLearnTasks: rawTasks.map((t, idx) => {
        const obj = (t ?? {}) as Record<string, unknown>;
        return {
          id: typeof obj["id"] === "string" ? obj["id"] : `task_${idx + 1}`,
          title: String(obj["title"] ?? ""),
          taskHashtag: typeof obj["taskHashtag"] === "string" ? obj["taskHashtag"] : null,
          taskUrl: typeof obj["url"] === "string" ? obj["url"] : null,
        };
      }),
      attachmentCount:
        rawAttachments.length > 0
          ? rawAttachments.length
          : Array.isArray(data["evidenceIds"])
            ? data["evidenceIds"].length
            : 0,
      status: String(data["status"] ?? "pending_review"),
      reviewerRemarks:
        typeof data["reviewerRemarks"] === "string" ? data["reviewerRemarks"] : null,
      reviewedBy: typeof data["reviewedBy"] === "string" ? data["reviewedBy"] : null,
      reviewedByRole:
        typeof data["reviewedByRole"] === "string" ? data["reviewedByRole"] : null,
      version: Number(data["version"] ?? 1),
      timestamp: toIso(data["submittedAt"] ?? data["updatedAt"]),
      reviewedAt: toIsoOrNull(data["reviewedAt"]),
    };
  });

  if (usedIndexFallback) {
    if (dayFilter && Number.isFinite(dayFilter) && dayFilter > 0) {
      docs = docs.filter((item) => item.dayNumber === dayFilter);
    }
    docs.sort((a, b) =>
      sortDir === "desc"
        ? Date.parse(b.timestamp) - Date.parse(a.timestamp)
        : Date.parse(a.timestamp) - Date.parse(b.timestamp)
    );
  }

  if (search) {
    docs = docs.filter(
      (item) =>
        item.studentName.toLowerCase().includes(search) ||
        (item.studentMuId ?? "").toLowerCase().includes(search) ||
        (item.taskHashtag ?? "").toLowerCase().includes(search)
    );
  }

  const hasMore = docs.length > pageSize;
  const items = docs.slice(0, pageSize);
  const nextCursor = hasMore ? items[items.length - 1]?.id ?? null : null;

  return jsonResponse({ type: "submissions", status, items, hasMore, nextCursor }, 200, requestId);
}

/**
 * GET /api/mentor/detail?type=submission|goal&id=...
 * Returns full detail for one authorized record, including approved personal goal context
 * and attachment metadata (never signs URLs until requested).
 */
export async function handleMentorDetail(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  const { isMentor } = await requireActiveReviewer(caller, env);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") === "goal" ? "goal" : "submission";
  const id = (url.searchParams.get("id") || "").trim();
  if (!id) throw new BadRequestError("Missing record id.");

  const db = getFirebaseAdminDb(env);

  if (type === "goal") {
    const snap = await db.collection("personalGoals").doc(id).get();
    if (!snap.exists) throw new NotFoundError("Personal goal not found.");
    const data = (snap.data() ?? {}) as Record<string, unknown>;
    if (isMentor && data["assignedMentorId"] !== caller.uid) {
      throw new ForbiddenError("FORBIDDEN", "You are not assigned to this student's goal.");
    }
    return jsonResponse(
      {
        type: "goal",
        item: {
          id: snap.id,
          studentUid: String(data["uid"] ?? ""),
          studentName: String(data["studentName"] ?? "Student"),
          studentMuId: typeof data["studentMuId"] === "string" ? data["studentMuId"] : null,
          title: String(data["title"] ?? ""),
          category: String(data["category"] ?? ""),
          description: String(data["description"] ?? ""),
          expectedOutcome: String(data["expectedOutcome"] ?? ""),
          status: String(data["verificationStatus"] ?? "pending_review"),
          reviewerRemarks:
            typeof data["reviewerRemarks"] === "string" ? data["reviewerRemarks"] : null,
          reviewedByRole:
            typeof data["reviewedByRole"] === "string" ? data["reviewedByRole"] : null,
          version: Number(data["version"] ?? 1),
          timestamp: toIso(data["updatedAt"] ?? data["createdAt"]),
          reviewedAt: toIsoOrNull(data["reviewedAt"]),
        },
      },
      200,
      requestId
    );
  }

  const snap = await db.collection("submissions").doc(id).get();
  if (!snap.exists) throw new NotFoundError("Submission not found.");
  const data = (snap.data() ?? {}) as Record<string, unknown>;
  if (isMentor && data["assignedMentorId"] !== caller.uid) {
    throw new ForbiddenError("FORBIDDEN", "You are not assigned to this student's submission.");
  }

  const enrollmentId = String(data["enrollmentId"] ?? "");
  const [goalSnap, logsSnap] = await Promise.all([
    enrollmentId ? db.collection("personalGoals").doc(enrollmentId).get() : Promise.resolve(null),
    db
      .collection("verificationLogs")
      .where("resourceId", "==", id)
      .orderBy("createdAt", "desc")
      .limit(10)
      .get()
      .catch(() => null),
  ]);

  const rawTasks = Array.isArray(data["muLearnTasks"]) ? data["muLearnTasks"] : [];
  const rawAttachments = Array.isArray(data["attachments"]) ? data["attachments"] : [];
  let attachments = rawAttachments
    .filter((a) => a && typeof a === "object")
    .map((a) => {
      const obj = a as Record<string, unknown>;
      return {
        id: String(obj["fileId"] ?? ""),
        provider: obj["provider"] === "backblaze-b2" ? "backblaze-b2" : "cloudinary",
        originalFilename: String(obj["fileName"] ?? "attachment"),
        contentType: typeof obj["contentType"] === "string" ? obj["contentType"] : undefined,
        bytes: Number(obj["size"] ?? 0),
      };
    })
    .filter((a) => a.id.length > 0);

  // Fallback for legacy Cloudinary submissions storing only evidenceIds
  if (attachments.length === 0 && Array.isArray(data["evidenceIds"])) {
    const evIds = data["evidenceIds"].map(String).slice(0, 5);
    const evSnaps = await Promise.all(evIds.map((eid) => db.collection("evidence").doc(eid).get()));
    attachments = evSnaps
      .filter((e) => e.exists)
      .map((e) => {
        const raw = (e.data() ?? {}) as Record<string, unknown>;
        return {
          id: e.id,
          provider: raw["provider"] === "backblaze-b2" ? "backblaze-b2" : "cloudinary",
          originalFilename: String(raw["fileName"] ?? raw["originalFilename"] ?? "evidence"),
          contentType: typeof raw["contentType"] === "string" ? raw["contentType"] : undefined,
          bytes: Number(raw["size"] ?? raw["bytes"] ?? 0),
        };
      });
  }

  return jsonResponse(
    {
      type: "submission",
      item: {
        id: snap.id,
        studentUid: String(data["uid"] ?? ""),
        studentName: String(data["studentName"] ?? "Student"),
        studentMuId: typeof data["studentMuId"] === "string" ? data["studentMuId"] : null,
        dayNumber: Number(data["dayNumber"] ?? 0),
        activityDate: String(data["activityDate"] ?? ""),
        approvedGoalTitle: goalSnap?.exists
          ? String((goalSnap.data() ?? {})["title"] ?? "")
          : null,
        activityDescription: String(data["activityDescription"] ?? ""),
        learningSummary:
          typeof data["learningSummary"] === "string" ? data["learningSummary"] : null,
        linkedinPostUrl: String(data["linkedinPostUrl"] ?? ""),
        declaredHashtags: Array.isArray(data["hashtags"]) ? data["hashtags"].map(String) : [],
        taskHashtag: typeof data["taskHashtag"] === "string" ? data["taskHashtag"] : null,
        muLearnTasks: rawTasks.map((t, idx) => {
          const obj = (t ?? {}) as Record<string, unknown>;
          return {
            id: typeof obj["id"] === "string" ? obj["id"] : `task_${idx + 1}`,
            title: String(obj["title"] ?? ""),
            taskHashtag: typeof obj["taskHashtag"] === "string" ? obj["taskHashtag"] : null,
            taskUrl: typeof obj["url"] === "string" ? obj["url"] : null,
          };
        }),
        additionalEvidenceUrl:
          typeof data["additionalEvidenceUrl"] === "string" ? data["additionalEvidenceUrl"] : null,
        attachments,
        status: String(data["status"] ?? "pending_review"),
        reviewerRemarks:
          typeof data["reviewerRemarks"] === "string" ? data["reviewerRemarks"] : null,
        reviewedBy: typeof data["reviewedBy"] === "string" ? data["reviewedBy"] : null,
        reviewedByRole:
          typeof data["reviewedByRole"] === "string" ? data["reviewedByRole"] : null,
        version: Number(data["version"] ?? 1),
        timestamp: toIso(data["submittedAt"] ?? data["updatedAt"]),
        reviewedAt: toIsoOrNull(data["reviewedAt"]),
        reviewHistory: logsSnap
          ? logsSnap.docs.map((l) => {
              const ld = (l.data() ?? {}) as Record<string, unknown>;
              return {
                id: l.id,
                reviewerRole: String(ld["reviewerRole"] ?? "admin"),
                previousStatus: String(ld["previousStatus"] ?? ""),
                newStatus: String(ld["newStatus"] ?? ""),
                remarks: typeof ld["remarks"] === "string" ? ld["remarks"] : null,
                createdAt: toIso(ld["createdAt"]),
              };
            })
          : [],
      },
    },
    200,
    requestId
  );
}
