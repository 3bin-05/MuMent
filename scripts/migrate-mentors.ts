/**
 * Safe, resumable, idempotent migration script for existing µMENT student accounts.
 *
 * Usage:
 *   Dry-run (default):
 *     npx tsx --tsconfig tsconfig.node.json scripts/migrate-mentors.ts
 *
 *   Apply against production (ONLY after explicit approval & backup):
 *     npx tsx --tsconfig tsconfig.node.json scripts/migrate-mentors.ts --apply --allow-production
 *
 * Optional flags:
 *   --allocate   Distribute unassigned students across active available mentors using least-loaded plan
 *
 * Guarantees:
 * - Never deletes or resets existing users, goals, submissions, or historical approvals.
 * - Never modifies historical task hashtags or recalculates past eligibility.
 * - Preserves existing admin accounts and existing mentor assignments.
 * - Safe to run multiple times (idempotent).
 */
import "dotenv/config";
import { FieldValue } from "firebase-admin/firestore";
import { getFirebaseAdminDb } from "../server/firebase-admin";
import {
  computeBalancedDistributionPlan,
  reassignStudentToMentor,
} from "../server/mentor-allocation";

const DEFAULT_CHALLENGE_ID = "audere-26";

async function main() {
  const args = new Set(process.argv.slice(2));
  const shouldApply = args.has("--apply");
  const allowProduction = args.has("--allow-production");
  const shouldAllocate = args.has("--allocate");

  if (shouldApply && !allowProduction && !process.env.FIRESTORE_EMULATOR_HOST) {
    console.error(
      "Refusing to mutate production Firestore without --allow-production. Run dry-run first."
    );
    process.exit(1);
  }

  const db = getFirebaseAdminDb(process.env);
  const [usersSnap, mentorsSnap, goalsSnap, subsSnap] = await Promise.all([
    db.collection("users").where("role", "==", "user").get(),
    db.collection("mentors").where("isActive", "==", true).where("availableForAssignment", "==", true).get(),
    db.collection("personalGoals").get(),
    db.collection("submissions").where("status", "==", "pending_review").get(),
  ]);

  let missingMentorFieldUsers = 0;
  let unassignedUsers = 0;
  const studentUids: string[] = [];
  const existingAssignments = new Map<string, string | null>();

  for (const doc of usersSnap.docs) {
    const data = (doc.data() ?? {}) as Record<string, unknown>;
    studentUids.push(doc.id);
    if (!("assignedMentorId" in data)) {
      missingMentorFieldUsers++;
    }
    const existing =
      typeof data["assignedMentorId"] === "string" && data["assignedMentorId"].trim()
        ? data["assignedMentorId"].trim()
        : null;
    existingAssignments.set(doc.id, existing);
    if (!existing) unassignedUsers++;
  }

  const mentors = mentorsSnap.docs.map((d) => {
    const data = (d.data() ?? {}) as Record<string, unknown>;
    return {
      uid: d.id,
      fullName: typeof data["fullName"] === "string" ? data["fullName"] : null,
      email: String(data["email"] ?? ""),
      currentCount: Math.max(0, Number(data["assignedStudentCount"] ?? 0)),
    };
  });

  const goalsMissingField = goalsSnap.docs.filter(
    (g) => !("assignedMentorId" in ((g.data() ?? {}) as Record<string, unknown>))
  ).length;
  const pendingSubsMissingField = subsSnap.docs.filter(
    (s) => !("assignedMentorId" in ((s.data() ?? {}) as Record<string, unknown>))
  ).length;

  console.log("=== µMENT Mentor Migration Report ===");
  console.log(
    JSON.stringify(
      {
        mode: shouldApply ? "APPLY" : "DRY_RUN",
        totalStudents: studentUids.length,
        missingMentorFieldUsers,
        unassignedUsers,
        goalsMissingField,
        pendingSubsMissingField,
        activeAvailableMentors: mentors.length,
        willAllocateUnassigned: shouldAllocate && mentors.length > 0,
      },
      null,
      2
    )
  );

  if (shouldAllocate && mentors.length > 0) {
    const plan = computeBalancedDistributionPlan({
      studentUids,
      mentors,
      preserveExisting: true,
      existingAssignments,
    });
    console.log("Proposed least-loaded allocation plan:");
    console.log(JSON.stringify(plan.mentorCounts, null, 2));

    if (shouldApply) {
      let applied = 0;
      for (const step of plan.assignments) {
        await reassignStudentToMentor({
          db,
          studentUid: step.studentUid,
          targetMentorId: step.toMentorId,
          challengeId: DEFAULT_CHALLENGE_ID,
          actorUid: "migration_script",
          actorEmail: "system@mument.local",
        });
        applied++;
      }
      console.log(`Applied ${applied} student mentor assignment(s).`);
    }
  }

  if (shouldApply && !shouldAllocate) {
    // Backfill explicit `assignedMentorId: null` where missing so equality queries find unassigned records cleanly
    let backfilledUsers = 0;
    const batch = db.batch();
    let ops = 0;
    for (const doc of usersSnap.docs) {
      const data = (doc.data() ?? {}) as Record<string, unknown>;
      if (!("assignedMentorId" in data)) {
        batch.update(doc.ref, {
          assignedMentorId: null,
          updatedAt: FieldValue.serverTimestamp(),
        });
        ops++;
        backfilledUsers++;
      }
      if (ops >= 400) break;
    }
    if (ops > 0) await batch.commit();
    console.log(`Backfilled assignedMentorId: null on ${backfilledUsers} user doc(s).`);
  }
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
