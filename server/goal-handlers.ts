import { FieldValue } from "firebase-admin/firestore";
import { ForbiddenError, jsonResponse, NotFoundError } from "../worker/lib/errors";
import { requireVerifiedAdminCaller } from "./auth";
import { getFirebaseAdminDb } from "./firebase-admin";
import { allocateStudentToLeastLoadedMentor } from "./mentor-allocation";

const DEFAULT_CHALLENGE_ID = "audere-26";

/**
 * POST /api/goals/sync-mentor
 * Called immediately after a student creates or revises their personal goal.
 * - Ensures the student has an assigned active mentor (least-loaded auto-allocation fallback).
 * - Atomically stamps `personalGoals/{enrollmentId}.assignedMentorId` so it enters the mentor's queue.
 * - Idempotently increments `mentors/{mentorUid}.pendingGoalCount` only once per pending transition.
 */
export async function handleSyncGoalMentor(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  if (caller.role !== "user") {
    throw new ForbiddenError("STUDENT_ONLY", "Only student accounts can sync personal goals.");
  }

  const body = (await request.json().catch(() => null)) as { challengeId?: unknown } | null;
  const challengeId =
    typeof body?.challengeId === "string" && body.challengeId.trim()
      ? body.challengeId.trim()
      : DEFAULT_CHALLENGE_ID;
  const enrollmentId = `${challengeId}_${caller.uid}`;

  const db = getFirebaseAdminDb(env);

  // Ensure student is assigned to an active mentor if any exist
  const alloc = await allocateStudentToLeastLoadedMentor({
    db,
    studentUid: caller.uid,
    challengeId,
  });

  const assignedMentorId = alloc.assignedMentorId;
  if (!assignedMentorId) {
    return jsonResponse(
      { ok: true, enrollmentId, assignedMentorId: null, fallbackToAdmin: true },
      200,
      requestId
    );
  }

  const goalRef = db.collection("personalGoals").doc(enrollmentId);
  const mentorRef = db.collection("mentors").doc(assignedMentorId);

  let updatedPendingCount = false;

  await db.runTransaction(async (tx) => {
    const [goalSnap, mentorSnap] = await Promise.all([tx.get(goalRef), tx.get(mentorRef)]);
    if (!goalSnap.exists) {
      throw new NotFoundError("Personal goal not found.");
    }
    const goal = (goalSnap.data() ?? {}) as Record<string, unknown>;
    if (goal["uid"] !== caller.uid) {
      throw new ForbiddenError("FORBIDDEN", "You cannot modify another student's personal goal.");
    }

    const prevMentorId =
      typeof goal["assignedMentorId"] === "string" && goal["assignedMentorId"].trim()
        ? goal["assignedMentorId"].trim()
        : null;
    const isPending = goal["verificationStatus"] === "pending_review";
    const lastCountedVersion = Number(goal["mentorPendingCountedVersion"] ?? 0);
    const currentVersion = Number(goal["version"] ?? 1);

    const needsMentorStamp = prevMentorId !== assignedMentorId;
    const needsPendingIncrement =
      alloc.alreadyAssigned &&
      isPending &&
      mentorSnap.exists &&
      (needsMentorStamp || lastCountedVersion < currentVersion);

    if (needsMentorStamp || needsPendingIncrement) {
      tx.update(goalRef, {
        assignedMentorId,
        ...(needsPendingIncrement ? { mentorPendingCountedVersion: currentVersion } : {}),
        updatedAt: goal["updatedAt"] ?? FieldValue.serverTimestamp(),
      });
    }

    if (needsPendingIncrement) {
      tx.update(mentorRef, {
        pendingGoalCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
      updatedPendingCount = true;
    }
  });

  return jsonResponse(
    { ok: true, enrollmentId, assignedMentorId, updatedPendingCount },
    200,
    requestId
  );
}
