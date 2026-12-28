import { FieldValue, Timestamp, type Firestore } from "firebase-admin/firestore";
import { BadRequestError, NotFoundError } from "../worker/lib/errors";

export interface AllocationCandidateMentor {
  uid: string;
  assignedStudentCount: number;
  lastAssignedAtMs: number;
  isActive: boolean;
  availableForAssignment: boolean;
}

/**
 * Pure least-loaded mentor selector with deterministic rotating tie-breaking:
 * 1. Lowest `assignedStudentCount`
 * 2. Oldest `lastAssignedAtMs` (rotates across equally loaded mentors)
 * 3. Lexicographical `uid` fallback
 */
export function selectLeastLoadedMentor(
  mentors: AllocationCandidateMentor[],
  excludeUid?: string | null
): AllocationCandidateMentor | null {
  const eligible = mentors.filter(
    (m) => m.isActive && m.availableForAssignment && (!excludeUid || m.uid !== excludeUid)
  );
  if (eligible.length === 0) return null;

  eligible.sort((a, b) => {
    if (a.assignedStudentCount !== b.assignedStudentCount) {
      return a.assignedStudentCount - b.assignedStudentCount;
    }
    if (a.lastAssignedAtMs !== b.lastAssignedAtMs) {
      return a.lastAssignedAtMs - b.lastAssignedAtMs;
    }
    return a.uid.localeCompare(b.uid);
  });

  return eligible[0] ?? null;
}

function toMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "string") {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

const DEFAULT_CHALLENGE_ID = "audere-26";

/**
 * Concurrency-safe least-loaded auto-allocation for a single student.
 * Runs inside a Firestore transaction so simultaneous registrations cannot skew workload counts.
 * If no mentors are active and available, leaves `assignedMentorId: null` (admin fallback queue).
 */
export async function allocateStudentToLeastLoadedMentor(params: {
  db: Firestore;
  studentUid: string;
  challengeId?: string;
  forceReassign?: boolean;
  actorUid?: string;
  actorEmail?: string;
}): Promise<{
  assignedMentorId: string | null;
  alreadyAssigned: boolean;
  fallbackToAdmin: boolean;
}> {
  const { db, studentUid, forceReassign = false } = params;
  const challengeId = params.challengeId || DEFAULT_CHALLENGE_ID;
  const enrollmentId = `${challengeId}_${studentUid}`;

  const userRef = db.collection("users").doc(studentUid);
  const profileRef = db.collection("studentProfiles").doc(studentUid);
  const enrollmentRef = db.collection("enrollments").doc(enrollmentId);
  const goalRef = db.collection("personalGoals").doc(enrollmentId);

  return db.runTransaction(async (tx) => {
    const [userSnap, profileSnap, enrollmentSnap, goalSnap, mentorsSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(profileRef),
      tx.get(enrollmentRef),
      tx.get(goalRef),
      tx.get(
        db
          .collection("mentors")
          .where("isActive", "==", true)
          .where("availableForAssignment", "==", true)
      ),
    ]);

    if (!userSnap.exists) {
      throw new NotFoundError("Student account not found.");
    }

    const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
    if (userData["role"] !== "user") {
      return { assignedMentorId: null, alreadyAssigned: false, fallbackToAdmin: false };
    }

    const existingMentorId =
      typeof userData["assignedMentorId"] === "string" && userData["assignedMentorId"].trim()
        ? userData["assignedMentorId"].trim()
        : null;

    if (existingMentorId && !forceReassign) {
      return { assignedMentorId: existingMentorId, alreadyAssigned: true, fallbackToAdmin: false };
    }

    const candidates: AllocationCandidateMentor[] = mentorsSnap.docs.map((d) => {
      const data = (d.data() ?? {}) as Record<string, unknown>;
      return {
        uid: d.id,
        assignedStudentCount: Math.max(0, Number(data["assignedStudentCount"] ?? 0)),
        lastAssignedAtMs: toMs(data["lastAssignedAt"]),
        isActive: data["isActive"] === true,
        availableForAssignment: data["availableForAssignment"] === true,
      };
    });

    const chosen = selectLeastLoadedMentor(candidates, studentUid);
    if (!chosen) {
      // No active available mentors — cleanly route to admin fallback queue
      return { assignedMentorId: null, alreadyAssigned: false, fallbackToAdmin: true };
    }

    if (existingMentorId === chosen.uid) {
      return { assignedMentorId: existingMentorId, alreadyAssigned: true, fallbackToAdmin: false };
    }

    // Fetch pending submissions for this student inside the transaction before writing
    const pendingSubsSnap = await tx.get(
      db
        .collection("submissions")
        .where("uid", "==", studentUid)
        .where("status", "==", "pending_review")
    );

    const hasPendingGoal =
      goalSnap.exists && (goalSnap.data() ?? {})["verificationStatus"] === "pending_review";
    const pendingSubCount = pendingSubsSnap.size;

    // Decrement old mentor counters safely if reassigning
    if (existingMentorId) {
      const oldRef = db.collection("mentors").doc(existingMentorId);
      const oldSnap = await tx.get(oldRef);
      if (oldSnap.exists) {
        const od = (oldSnap.data() ?? {}) as Record<string, unknown>;
        tx.update(oldRef, {
          assignedStudentCount: Math.max(0, Number(od["assignedStudentCount"] ?? 0) - 1),
          ...(hasPendingGoal
            ? { pendingGoalCount: Math.max(0, Number(od["pendingGoalCount"] ?? 0) - 1) }
            : {}),
          ...(pendingSubCount > 0
            ? {
                pendingSubmissionCount: Math.max(
                  0,
                  Number(od["pendingSubmissionCount"] ?? 0) - pendingSubCount
                ),
              }
            : {}),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }

    const newMentorRef = db.collection("mentors").doc(chosen.uid);
    tx.update(newMentorRef, {
      assignedStudentCount: FieldValue.increment(1),
      ...(hasPendingGoal ? { pendingGoalCount: FieldValue.increment(1) } : {}),
      ...(pendingSubCount > 0
        ? { pendingSubmissionCount: FieldValue.increment(pendingSubCount) }
        : {}),
      lastAssignedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    tx.update(userRef, {
      assignedMentorId: chosen.uid,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (profileSnap.exists) {
      tx.update(profileRef, {
        assignedMentorId: chosen.uid,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (enrollmentSnap.exists) {
      tx.update(enrollmentRef, {
        assignedMentorId: chosen.uid,
      });
    }
    if (hasPendingGoal) {
      tx.update(goalRef, {
        assignedMentorId: chosen.uid,
        mentorPendingCountedVersion: Number((goalSnap.data() ?? {})["version"] ?? 1),
      });
    }
    for (const subDoc of pendingSubsSnap.docs) {
      tx.update(subDoc.ref, {
        assignedMentorId: chosen.uid,
      });
    }

    if (params.actorUid) {
      const logRef = db.collection("auditLogs").doc();
      tx.set(logRef, {
        id: logRef.id,
        actorUid: params.actorUid,
        actorEmail: params.actorEmail ?? "",
        action: existingMentorId ? "student_mentor_reassigned" : "student_mentor_allocated",
        resourceType: "user",
        resourceId: studentUid,
        metadata: {
          previousMentorId: existingMentorId,
          assignedMentorId: chosen.uid,
          movedPendingGoal: hasPendingGoal,
          movedPendingSubmissions: pendingSubCount,
        },
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return { assignedMentorId: chosen.uid, alreadyAssigned: false, fallbackToAdmin: false };
  });
}

/**
 * Atomically reassigns a single student to a specific mentor (or null for admin fallback queue).
 * Updates student, profile, enrollment, pending personal goal, pending submissions, and workload counts.
 * Historical reviewed records keep their original reviewer identity untouched.
 */
export async function reassignStudentToMentor(params: {
  db: Firestore;
  studentUid: string;
  targetMentorId: string | null;
  challengeId?: string;
  actorUid: string;
  actorEmail: string;
}): Promise<{
  previousMentorId: string | null;
  newMentorId: string | null;
  movedPendingGoal: boolean;
  movedPendingSubmissions: number;
}> {
  const { db, studentUid, targetMentorId, actorUid, actorEmail } = params;
  const challengeId = params.challengeId || DEFAULT_CHALLENGE_ID;
  const enrollmentId = `${challengeId}_${studentUid}`;

  if (targetMentorId && targetMentorId === studentUid) {
    throw new BadRequestError("A user cannot be assigned as their own mentor.");
  }

  return db.runTransaction(async (tx) => {
    const userRef = db.collection("users").doc(studentUid);
    const profileRef = db.collection("studentProfiles").doc(studentUid);
    const enrollmentRef = db.collection("enrollments").doc(enrollmentId);
    const goalRef = db.collection("personalGoals").doc(enrollmentId);

    const [userSnap, profileSnap, enrollmentSnap, goalSnap, pendingSubsSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(profileRef),
      tx.get(enrollmentRef),
      tx.get(goalRef),
      tx.get(
        db
          .collection("submissions")
          .where("uid", "==", studentUid)
          .where("status", "==", "pending_review")
      ),
    ]);

    if (!userSnap.exists) {
      throw new NotFoundError("Student account not found.");
    }

    const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
    const previousMentorId =
      typeof userData["assignedMentorId"] === "string" && userData["assignedMentorId"].trim()
        ? userData["assignedMentorId"].trim()
        : null;

    if (targetMentorId) {
      const targetUserSnap = await tx.get(db.collection("users").doc(targetMentorId));
      const targetMentorSnap = await tx.get(db.collection("mentors").doc(targetMentorId));
      if (
        !targetUserSnap.exists ||
        (targetUserSnap.data() ?? {})["role"] !== "mentor" ||
        !targetMentorSnap.exists ||
        (targetMentorSnap.data() ?? {})["isActive"] !== true
      ) {
        throw new BadRequestError("Target mentor is not active or does not exist.");
      }
    }

    if (previousMentorId === targetMentorId) {
      return {
        previousMentorId,
        newMentorId: targetMentorId,
        movedPendingGoal: false,
        movedPendingSubmissions: 0,
      };
    }

    const hasPendingGoal =
      goalSnap.exists && (goalSnap.data() ?? {})["verificationStatus"] === "pending_review";
    const pendingSubCount = pendingSubsSnap.size;

    if (previousMentorId) {
      const prevMentorRef = db.collection("mentors").doc(previousMentorId);
      const prevMentorSnap = await tx.get(prevMentorRef);
      if (prevMentorSnap.exists) {
        const pd = (prevMentorSnap.data() ?? {}) as Record<string, unknown>;
        tx.update(prevMentorRef, {
          assignedStudentCount: Math.max(0, Number(pd["assignedStudentCount"] ?? 0) - 1),
          ...(hasPendingGoal
            ? { pendingGoalCount: Math.max(0, Number(pd["pendingGoalCount"] ?? 0) - 1) }
            : {}),
          ...(pendingSubCount > 0
            ? {
                pendingSubmissionCount: Math.max(
                  0,
                  Number(pd["pendingSubmissionCount"] ?? 0) - pendingSubCount
                ),
              }
            : {}),
          updatedAt: FieldValue.serverTimestamp(),
        });
      }
    }

    if (targetMentorId) {
      const newMentorRef = db.collection("mentors").doc(targetMentorId);
      tx.update(newMentorRef, {
        assignedStudentCount: FieldValue.increment(1),
        ...(hasPendingGoal ? { pendingGoalCount: FieldValue.increment(1) } : {}),
        ...(pendingSubCount > 0
          ? { pendingSubmissionCount: FieldValue.increment(pendingSubCount) }
          : {}),
        lastAssignedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    tx.update(userRef, {
      assignedMentorId: targetMentorId,
      updatedAt: FieldValue.serverTimestamp(),
    });
    if (profileSnap.exists) {
      tx.update(profileRef, {
        assignedMentorId: targetMentorId,
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    if (enrollmentSnap.exists) {
      tx.update(enrollmentRef, {
        assignedMentorId: targetMentorId,
      });
    }
    if (hasPendingGoal) {
      tx.update(goalRef, {
        assignedMentorId: targetMentorId,
        mentorPendingCountedVersion: Number((goalSnap.data() ?? {})["version"] ?? 1),
      });
    }
    for (const subDoc of pendingSubsSnap.docs) {
      tx.update(subDoc.ref, {
        assignedMentorId: targetMentorId,
      });
    }

    const logRef = db.collection("auditLogs").doc();
    tx.set(logRef, {
      id: logRef.id,
      actorUid,
      actorEmail,
      action: targetMentorId ? "student_mentor_reassigned" : "student_unassigned_to_admin_fallback",
      resourceType: "user",
      resourceId: studentUid,
      metadata: {
        previousMentorId,
        newMentorId: targetMentorId,
        movedPendingGoal: hasPendingGoal,
        movedPendingSubmissions: pendingSubCount,
      },
      createdAt: FieldValue.serverTimestamp(),
    });

    return {
      previousMentorId,
      newMentorId: targetMentorId,
      movedPendingGoal: hasPendingGoal,
      movedPendingSubmissions: pendingSubCount,
    };
  });
}

/**
 * Pure balanced distribution calculator used for admin redistribution previews.
 * Example: 500 students / 3 mentors => 167, 167, 166.
 */
export function computeBalancedDistributionPlan(params: {
  studentUids: string[];
  mentors: Array<{ uid: string; fullName: string | null; email: string; currentCount: number }>;
  preserveExisting: boolean;
  existingAssignments: Map<string, string | null>;
}): {
  assignments: Array<{ studentUid: string; fromMentorId: string | null; toMentorId: string }>;
  mentorCounts: Array<{ uid: string; fullName: string | null; email: string; before: number; after: number }>;
} {
  if (params.mentors.length === 0) {
    return { assignments: [], mentorCounts: [] };
  }

  const counts = new Map<string, number>();
  for (const m of params.mentors) {
    counts.set(m.uid, params.preserveExisting ? m.currentCount : 0);
  }

  const sortedMentorIds = params.mentors.map((m) => m.uid).sort((a, b) => a.localeCompare(b));
  const assignments: Array<{ studentUid: string; fromMentorId: string | null; toMentorId: string }> =
    [];

  // Round-robin least-loaded assignment
  let rotateCursor = 0;
  for (const uid of [...params.studentUids].sort((a, b) => a.localeCompare(b))) {
    const current = params.existingAssignments.get(uid) ?? null;
    if (params.preserveExisting && current) continue;

    let bestId = sortedMentorIds[rotateCursor % sortedMentorIds.length]!;
    let bestCount = counts.get(bestId) ?? 0;

    for (let offset = 1; offset < sortedMentorIds.length; offset++) {
      const idx = (rotateCursor + offset) % sortedMentorIds.length;
      const candId = sortedMentorIds[idx]!;
      const candCount = counts.get(candId) ?? 0;
      if (candCount < bestCount) {
        bestId = candId;
        bestCount = candCount;
      }
    }

    rotateCursor = (rotateCursor + 1) % sortedMentorIds.length;
    counts.set(bestId, bestCount + 1);
    assignments.push({
      studentUid: uid,
      fromMentorId: current,
      toMentorId: bestId,
    });
  }

  const mentorCounts = params.mentors.map((m) => ({
    uid: m.uid,
    fullName: m.fullName,
    email: m.email,
    before: m.currentCount,
    after: counts.get(m.uid) ?? 0,
  }));

  return { assignments, mentorCounts };
}
