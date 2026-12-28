import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import {
  BadRequestError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "../worker/lib/errors";
import { requireAdmin, requireVerifiedAdminCaller } from "./auth";
import { getFirebaseAdminDb } from "./firebase-admin";
import {
  allocateStudentToLeastLoadedMentor,
  computeBalancedDistributionPlan,
  reassignStudentToMentor,
} from "./mentor-allocation";
import type { MentorDoc, MentorSummaryStats } from "../shared/types/domain";

const DEFAULT_CHALLENGE_ID = "audere-26";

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

const promoteMentorSchema = z
  .object({
    uid: z.string().trim().min(2).max(128),
    isActive: z.boolean().optional().default(true),
    availableForAssignment: z.boolean().optional().default(true),
  })
  .strict();

const updateMentorSchema = z
  .object({
    uid: z.string().trim().min(2).max(128),
    isActive: z.boolean().optional(),
    availableForAssignment: z.boolean().optional(),
  })
  .strict();

const demoteMentorSchema = z
  .object({
    uid: z.string().trim().min(2).max(128),
    reassignToMentorId: z.string().trim().max(128).nullable().optional().default(null),
  })
  .strict();

const allocateSchema = z
  .object({
    mode: z.enum(["preview", "apply"]).default("preview"),
    scope: z.enum(["unassigned", "all", "single", "selected"]).default("unassigned"),
    studentUids: z.array(z.string().trim().min(2).max(128)).max(1000).optional(),
    targetMentorId: z.string().trim().max(128).nullable().optional(),
  })
  .strict();

/**
 * GET /api/admin/mentors
 * Returns compact mentor list + summary metrics from `mentors` collection & count queries
 * (never scans all historical submissions).
 */
export async function handleAdminListMentors(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const db = getFirebaseAdminDb(env);
  const [mentorsSnap, totalStudentsSnap, pendingGoalsSnap, pendingSubsSnap] = await Promise.all([
    db.collection("mentors").orderBy("createdAt", "asc").get(),
    db
      .collection("users")
      .where("role", "==", "user")
      .count()
      .get()
      .catch(() => ({ data: () => ({ count: 0 }) })),
    db
      .collection("personalGoals")
      .where("verificationStatus", "==", "pending_review")
      .limit(2000)
      .get()
      .catch(() => null),
    db
      .collection("submissions")
      .where("status", "==", "pending_review")
      .limit(2000)
      .get()
      .catch(() => null),
  ]);

  const mentors: MentorDoc[] = mentorsSnap.docs.map((d) => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    return {
      uid: d.id,
      email: String(data["email"] ?? ""),
      fullName: typeof data["fullName"] === "string" ? data["fullName"] : null,
      avatarUrl: typeof data["avatarUrl"] === "string" ? data["avatarUrl"] : null,
      isActive: data["isActive"] === true,
      availableForAssignment: data["availableForAssignment"] === true,
      assignedStudentCount: Math.max(0, Number(data["assignedStudentCount"] ?? 0)),
      pendingGoalCount: Math.max(0, Number(data["pendingGoalCount"] ?? 0)),
      pendingSubmissionCount: Math.max(0, Number(data["pendingSubmissionCount"] ?? 0)),
      totalApprovedReviews: Math.max(0, Number(data["totalApprovedReviews"] ?? 0)),
      totalRejectedReviews: Math.max(0, Number(data["totalRejectedReviews"] ?? 0)),
      lastAssignedAt: toIsoOrNull(data["lastAssignedAt"]),
      createdAt: toIso(data["createdAt"]),
      createdBy: String(data["createdBy"] ?? ""),
      updatedAt: toIso(data["updatedAt"]),
    };
  });

  const assignedStudents = mentors.reduce((sum, m) => sum + m.assignedStudentCount, 0);
  const unassignedPendingGoalsCount = pendingGoalsSnap
    ? pendingGoalsSnap.docs.filter((d) => {
        const val = (d.data() ?? {})["assignedMentorId"];
        return typeof val !== "string" || !val.trim();
      }).length
    : 0;
  const unassignedPendingSubsCount = pendingSubsSnap
    ? pendingSubsSnap.docs.filter((d) => {
        const val = (d.data() ?? {})["assignedMentorId"];
        return typeof val !== "string" || !val.trim();
      }).length
    : 0;

  const summary: MentorSummaryStats = {
    totalMentors: mentors.length,
    activeMentors: mentors.filter((m) => m.isActive).length,
    inactiveMentors: mentors.filter((m) => !m.isActive).length,
    assignedStudents,
    // Firestore `where(field, "==", null)` omits docs where field is absent; derive cleanly from totals
    unassignedStudents: Math.max(0, totalStudentsSnap.data().count - assignedStudents),
    pendingGoalReviews:
      mentors.reduce((sum, m) => sum + m.pendingGoalCount, 0) + unassignedPendingGoalsCount,
    pendingSubmissionReviews:
      mentors.reduce((sum, m) => sum + m.pendingSubmissionCount, 0) + unassignedPendingSubsCount,
    totalApprovedReviews: mentors.reduce((sum, m) => sum + m.totalApprovedReviews, 0),
    totalRejectedReviews: mentors.reduce((sum, m) => sum + m.totalRejectedReviews, 0),
  };

  return jsonResponse({ mentors, summary }, 200, requestId);
}

/**
 * GET /api/admin/mentors/candidates?q=...
 * Searches existing registered users by name, email, or µ-ID for the Add Mentor drawer.
 */
export async function handleAdminSearchMentorCandidates(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") || "").trim().toLowerCase();

  const db = getFirebaseAdminDb(env);
  const [usersSnap, profilesSnap] = await Promise.all([
    db.collection("users").limit(200).get(),
    db.collection("studentProfiles").limit(200).get(),
  ]);

  const muIdByUid = new Map<string, string>();
  for (const p of profilesSnap.docs) {
    const pd = (p.data() ?? {}) as Record<string, unknown>;
    if (typeof pd["muId"] === "string") {
      muIdByUid.set(p.id, pd["muId"]);
    }
  }

  let candidates = usersSnap.docs
    .map((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      return {
        uid: d.id,
        fullName: typeof data["displayName"] === "string" ? data["displayName"] : null,
        email: String(data["email"] ?? ""),
        avatarUrl: typeof data["photoURL"] === "string" ? data["photoURL"] : null,
        role: String(data["role"] ?? "user"),
        accountStatus: String(data["accountStatus"] ?? "active"),
        muId: muIdByUid.get(d.id) ?? null,
      };
    })
    .filter((u) => u.accountStatus === "active" && u.role !== "admin" && u.uid !== caller.uid);

  if (q) {
    candidates = candidates.filter(
      (u) =>
        (u.fullName ?? "").toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.muId ?? "").toLowerCase().includes(q)
    );
  }

  return jsonResponse({ candidates: candidates.slice(0, 30) }, 200, requestId);
}

/**
 * POST /api/admin/mentors/promote
 * Converts an existing registered user account to `role: "mentor"` safely.
 */
export async function handleAdminPromoteMentor(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const rawBody = await request.json().catch(() => null);
  const parsed = promoteMentorSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid mentor promotion payload.");
  }

  const { uid, isActive, availableForAssignment } = parsed.data;
  if (uid === caller.uid) {
    throw new ForbiddenError("FORBIDDEN", "Administrators cannot convert their own account to mentor.");
  }

  const db = getFirebaseAdminDb(env);
  const userRef = db.collection("users").doc(uid);
  const mentorRef = db.collection("mentors").doc(uid);

  await db.runTransaction(async (tx) => {
    const [userSnap, mentorSnap] = await Promise.all([tx.get(userRef), tx.get(mentorRef)]);
    if (!userSnap.exists) {
      throw new NotFoundError("Selected user account does not exist.");
    }
    const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
    if (userData["role"] === "admin") {
      throw new BadRequestError("Administrator accounts cannot be converted to mentor.");
    }

    const email = String(userData["email"] ?? "");
    const fullName = typeof userData["displayName"] === "string" ? userData["displayName"] : null;
    const avatarUrl = typeof userData["photoURL"] === "string" ? userData["photoURL"] : null;

    tx.update(userRef, {
      role: "mentor",
      updatedAt: FieldValue.serverTimestamp(),
    });

    if (mentorSnap.exists) {
      tx.update(mentorRef, {
        email,
        fullName,
        avatarUrl,
        isActive,
        availableForAssignment,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else {
      tx.set(mentorRef, {
        uid,
        email,
        fullName,
        avatarUrl,
        isActive,
        availableForAssignment,
        assignedStudentCount: 0,
        pendingGoalCount: 0,
        pendingSubmissionCount: 0,
        totalApprovedReviews: 0,
        totalRejectedReviews: 0,
        lastAssignedAt: null,
        createdAt: FieldValue.serverTimestamp(),
        createdBy: caller.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const logRef = db.collection("auditLogs").doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: "mentor_promoted",
      resourceType: "user",
      resourceId: uid,
      metadata: { email, isActive, availableForAssignment },
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return jsonResponse({ ok: true, uid, role: "mentor" }, 200, requestId);
}

/**
 * POST /api/admin/mentors/update
 * Updates mentor availability (`availableForAssignment`) or active status (`isActive`).
 * Temporary unavailability preserves existing student ownership.
 */
export async function handleAdminUpdateMentor(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const rawBody = await request.json().catch(() => null);
  const parsed = updateMentorSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid mentor update payload.");
  }

  const { uid, isActive, availableForAssignment } = parsed.data;
  const db = getFirebaseAdminDb(env);
  const mentorRef = db.collection("mentors").doc(uid);

  const updates: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (isActive !== undefined) {
    updates["isActive"] = isActive;
    // Deactivated mentors should not receive new auto-assignments
    if (!isActive && availableForAssignment === undefined) {
      updates["availableForAssignment"] = false;
    }
  }
  if (availableForAssignment !== undefined) {
    updates["availableForAssignment"] = availableForAssignment;
  }

  await db.runTransaction(async (tx) => {
    const userRef = db.collection("users").doc(uid);
    const [snap, userSnap] = await Promise.all([tx.get(mentorRef), tx.get(userRef)]);
    if (!snap.exists) {
      throw new NotFoundError("Mentor record not found.");
    }
    if (!userSnap.exists) {
      throw new NotFoundError("User account not found.");
    }
    const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
    if (isActive === true && userData["role"] === "admin") {
      throw new BadRequestError("Administrator accounts cannot be converted to mentor.");
    }

    tx.update(mentorRef, updates);

    // Keep users/{uid}.role synchronized when activating a previously demoted mentor
    if (isActive === true && userData["role"] !== "mentor") {
      tx.update(userRef, {
        role: "mentor",
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const logRef = db.collection("auditLogs").doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: "mentor_updated",
      resourceType: "mentor",
      resourceId: uid,
      metadata: { isActive, availableForAssignment },
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  return jsonResponse({ ok: true, uid }, 200, requestId);
}

/**
 * POST /api/admin/mentors/demote
 * Removes mentor privileges permanently, safely moves existing student assignments and
 * pending reviews to `reassignToMentorId` (or `null` admin fallback queue), and preserves
 * all historical review records.
 */
export async function handleAdminDemoteMentor(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const rawBody = await request.json().catch(() => null);
  const parsed = demoteMentorSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid mentor demotion payload.");
  }

  const { uid, reassignToMentorId } = parsed.data;
  if (reassignToMentorId && reassignToMentorId === uid) {
    throw new BadRequestError("Cannot reassign students to the mentor being removed.");
  }

  const db = getFirebaseAdminDb(env);

  // Immediately revoke role & mentor active flags first so stale sessions lose access right away
  await db.runTransaction(async (tx) => {
    const [userSnap, mentorSnap] = await Promise.all([
      tx.get(db.collection("users").doc(uid)),
      tx.get(db.collection("mentors").doc(uid)),
    ]);
    if (!userSnap.exists) throw new NotFoundError("Mentor user document not found.");
    if ((userSnap.data() ?? {})["role"] === "admin") {
      throw new BadRequestError("Cannot demote an administrator.");
    }

    tx.update(db.collection("users").doc(uid), {
      role: "user",
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (mentorSnap.exists) {
      tx.update(db.collection("mentors").doc(uid), {
        isActive: false,
        availableForAssignment: false,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    const logRef = db.collection("auditLogs").doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid: caller.uid,
      actorEmail: caller.email,
      actorRole: caller.role,
      action: "mentor_demoted",
      resourceType: "user",
      resourceId: uid,
      metadata: { reassignToMentorId },
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  // Safely reassign all students & pending reviews belonging to the demoted mentor
  const assignedSnap = await db
    .collection("users")
    .where("role", "==", "user")
    .where("assignedMentorId", "==", uid)
    .get();

  let reassignedCount = 0;
  for (const studentDoc of assignedSnap.docs) {
    await reassignStudentToMentor({
      db,
      studentUid: studentDoc.id,
      targetMentorId: reassignToMentorId ?? null,
      challengeId: DEFAULT_CHALLENGE_ID,
      actorUid: caller.uid,
      actorEmail: caller.email,
    });
    reassignedCount++;
  }

  return jsonResponse(
    { ok: true, uid, role: "user", reassignedStudents: reassignedCount },
    200,
    requestId
  );
}

/**
 * GET /api/admin/mentors/students?mentorId=...
 * Lists students currently assigned to a given mentor (bounded).
 */
export async function handleAdminMentorStudents(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const url = new URL(request.url);
  const mentorId = (url.searchParams.get("mentorId") || "").trim();
  if (!mentorId) throw new BadRequestError("mentorId is required.");

  const db = getFirebaseAdminDb(env);
  const snap = await db
    .collection("users")
    .where("role", "==", "user")
    .where("assignedMentorId", "==", mentorId)
    .limit(200)
    .get();

  const students = snap.docs.map((d) => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    return {
      uid: d.id,
      fullName: typeof data["displayName"] === "string" ? data["displayName"] : null,
      email: String(data["email"] ?? ""),
      assignedMentorId: mentorId,
    };
  });

  return jsonResponse({ students }, 200, requestId);
}

/**
 * POST /api/admin/mentors/allocate
 * Supports dry-run `preview` and controlled `apply` for:
 * - single student reassignment
 * - selected students reassignment
 * - unassigned students balanced distribution
 * - full redistribution across active mentors
 */
export async function handleAdminAllocateMentors(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  requireAdmin(caller);

  const rawBody = await request.json().catch(() => null);
  const parsed = allocateSchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError("Invalid mentor allocation payload.");
  }

  const input = parsed.data;
  const db = getFirebaseAdminDb(env);

  // Single or selected explicit target reassignment
  if (input.scope === "single" || input.scope === "selected") {
    const uids = input.studentUids ?? [];
    if (uids.length === 0) {
      throw new BadRequestError("Select at least one student to reassign.");
    }
    if (input.mode === "preview") {
      return jsonResponse(
        {
          mode: "preview",
          scope: input.scope,
          proposedChanges: uids.length,
          targetMentorId: input.targetMentorId ?? null,
        },
        200,
        requestId
      );
    }

    let movedPendingGoals = 0;
    let movedPendingSubmissions = 0;
    for (const studentUid of uids) {
      const res = await reassignStudentToMentor({
        db,
        studentUid,
        targetMentorId: input.targetMentorId ?? null,
        challengeId: DEFAULT_CHALLENGE_ID,
        actorUid: caller.uid,
        actorEmail: caller.email,
      });
      if (res.movedPendingGoal) movedPendingGoals++;
      movedPendingSubmissions += res.movedPendingSubmissions;
    }

    return jsonResponse(
      {
        mode: "apply",
        scope: input.scope,
        reassignedStudents: uids.length,
        movedPendingGoals,
        movedPendingSubmissions,
      },
      200,
      requestId
    );
  }

  // Balanced distribution preview or apply across active mentors
  const [activeMentorsSnap, studentsSnap] = await Promise.all([
    db.collection("mentors").where("isActive", "==", true).where("availableForAssignment", "==", true).get(),
    db.collection("users").where("role", "==", "user").limit(2000).get(),
  ]);

  const mentors = activeMentorsSnap.docs.map((d) => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    return {
      uid: d.id,
      fullName: typeof data["fullName"] === "string" ? data["fullName"] : null,
      email: String(data["email"] ?? ""),
      currentCount: Math.max(0, Number(data["assignedStudentCount"] ?? 0)),
    };
  });

  if (mentors.length === 0) {
    throw new BadRequestError(
      "No active mentors available for allocation. Promote and activate at least one mentor first."
    );
  }

  const existingAssignments = new Map<string, string | null>();
  const studentUids: string[] = [];
  for (const s of studentsSnap.docs) {
    const data = (s.data() ?? {}) as Record<string, unknown>;
    const existing =
      typeof data["assignedMentorId"] === "string" && data["assignedMentorId"].trim()
        ? data["assignedMentorId"].trim()
        : null;
    existingAssignments.set(s.id, existing);
    studentUids.push(s.id);
  }

  const plan = computeBalancedDistributionPlan({
    studentUids,
    mentors,
    preserveExisting: input.scope === "unassigned",
    existingAssignments,
  });

  if (input.mode === "preview") {
    return jsonResponse(
      {
        mode: "preview",
        scope: input.scope,
        totalStudents: studentUids.length,
        proposedChanges: plan.assignments.filter((a) => a.fromMentorId !== a.toMentorId).length,
        mentorCounts: plan.mentorCounts,
      },
      200,
      requestId
    );
  }

  let applied = 0;
  for (const step of plan.assignments) {
    if (step.fromMentorId === step.toMentorId) continue;
    await reassignStudentToMentor({
      db,
      studentUid: step.studentUid,
      targetMentorId: step.toMentorId,
      challengeId: DEFAULT_CHALLENGE_ID,
      actorUid: caller.uid,
      actorEmail: caller.email,
    });
    applied++;
  }

  return jsonResponse(
    {
      mode: "apply",
      scope: input.scope,
      appliedChanges: applied,
      mentorCounts: plan.mentorCounts,
    },
    200,
    requestId
  );
}

/**
 * POST /api/onboarding/assign-mentor
 * Called immediately after student onboarding completes (idempotent, concurrency-safe).
 */
export async function handleAutoAssignMentor(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  if (caller.role !== "user") {
    return jsonResponse(
      { assignedMentorId: null, alreadyAssigned: false, fallbackToAdmin: false },
      200,
      requestId
    );
  }

  const db = getFirebaseAdminDb(env);
  const result = await allocateStudentToLeastLoadedMentor({
    db,
    studentUid: caller.uid,
    challengeId: DEFAULT_CHALLENGE_ID,
    actorUid: caller.uid,
    actorEmail: caller.email,
  });

  return jsonResponse(result, 200, requestId);
}
