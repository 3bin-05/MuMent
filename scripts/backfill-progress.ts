import "dotenv/config";
import {
  listCollectionDocuments,
  resolveFirestoreRestTarget,
  upsertDocument,
} from "./_firestore-rest";

const PROGRESS_SCHEMA_VERSION = 1;
const PRIMARY_CHALLENGE_ID = process.env.CHALLENGE_ID || "audere-26";

type SubmissionStatus = "pending_review" | "verified" | "rejected";
type GoalStatus = "pending_review" | "approved" | "rejected";

interface ProgressBackfillPayload {
  uid: string;
  challengeId: string;
  enrollmentId: string;
  goalStatus: GoalStatus | null;
  goalTitle: string | null;
  goalCategory: string | null;
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  totalMulearnTasks: number;
  dayStatuses: Record<string, SubmissionStatus>;
  dayTaskCounts: Record<string, number>;
  lastSubmittedAt: string | null;
  lastReviewedAt: string | null;
  schemaVersion: number;
  updatedAt: string;
}

/**
 * Idempotent backfill script for `progress/{enrollmentId}` summary documents.
 *
 * Usage:
 *   Dry-run (default, zero writes):
 *     tsx --tsconfig tsconfig.node.json scripts/backfill-progress.ts
 *
 *   Apply writes (manual operator step only):
 *     tsx --tsconfig tsconfig.node.json scripts/backfill-progress.ts --apply
 *
 *   Production safeguard:
 *     Requires BOTH --apply AND --allow-production when ENVIRONMENT=production.
 *
 * Required privileges:
 *   - Either FIRESTORE_EMULATOR_HOST (local emulator)
 *   - Or GOOGLE_APPLICATION_CREDENTIALS pointing to a service account JSON with datastore access.
 *
 * Cost estimate:
 *   Reads:  |enrollments| + |personalGoals| + |submissions|
 *   Writes: |enrollments| (only when --apply is specified; skipped if unchanged? No, upserts exact state idempotently)
 */
async function main() {
  const apply = process.argv.includes("--apply");
  const allowProd = process.argv.includes("--allow-production");

  if (apply && process.env.ENVIRONMENT === "production" && !allowProd) {
    throw new Error(
      "Refusing to write progress summaries in production without both --apply and --allow-production."
    );
  }

  const target = await resolveFirestoreRestTarget();
  console.log(
    `[backfill-progress] Project: ${target.projectId} | Mode: ${apply ? "APPLY (WRITING)" : "DRY-RUN (read-only)"}`
  );

  const [enrollments, goals, submissions] = await Promise.all([
    listCollectionDocuments(target, "enrollments"),
    listCollectionDocuments(target, "personalGoals"),
    listCollectionDocuments(target, "submissions"),
  ]);

  console.log(
    `[backfill-progress] Loaded ${enrollments.length} enrollments, ${goals.length} goals, ${submissions.length} submissions.`
  );

  const goalByEnrollment = new Map<string, Record<string, unknown>>();
  for (const g of goals) {
    const enrollmentId = String(g.data["enrollmentId"] ?? g.id);
    goalByEnrollment.set(enrollmentId, g.data);
  }

  const subsByEnrollment = new Map<string, Array<Record<string, unknown>>>();
  for (const s of submissions) {
    const enrollmentId = String(s.data["enrollmentId"] ?? "");
    if (!enrollmentId) continue;
    const list = subsByEnrollment.get(enrollmentId) ?? [];
    list.push(s.data);
    subsByEnrollment.set(enrollmentId, list);
  }

  const enrollmentIds = new Set<string>();
  for (const e of enrollments) enrollmentIds.add(e.id);
  for (const eid of goalByEnrollment.keys()) enrollmentIds.add(eid);
  for (const eid of subsByEnrollment.keys()) enrollmentIds.add(eid);

  const nowIso = new Date().toISOString();
  let written = 0;
  let skipped = 0;

  const payloads: ProgressBackfillPayload[] = [];

  for (const enrollmentId of Array.from(enrollmentIds).sort()) {
    const eDoc = enrollments.find((e) => e.id === enrollmentId)?.data;
    const gDoc = goalByEnrollment.get(enrollmentId);
    const eSubs = subsByEnrollment.get(enrollmentId) ?? [];

    const uid = String(
      eDoc?.["uid"] ?? gDoc?.["uid"] ?? eSubs[0]?.["uid"] ?? ""
    );
    const challengeId = String(
      eDoc?.["challengeId"] ?? gDoc?.["challengeId"] ?? eSubs[0]?.["challengeId"] ?? PRIMARY_CHALLENGE_ID
    );

    if (!uid) {
      skipped += 1;
      console.warn(`[backfill-progress] Skipping ${enrollmentId}: missing uid.`);
      continue;
    }

    const dayStatuses: Record<string, SubmissionStatus> = {};
    const dayTaskCounts: Record<string, number> = {};
    let lastSubmittedAt: string | null = null;
    let lastReviewedAt: string | null = null;

    for (const sub of eSubs) {
      const dayId = String(sub["dayId"] ?? "");
      const status = sub["status"];
      if (
        !dayId ||
        (status !== "verified" && status !== "pending_review" && status !== "rejected")
      ) {
        continue;
      }

      const tasks = Array.isArray(sub["muLearnTasks"]) ? sub["muLearnTasks"] : [];
      dayStatuses[dayId] = status;
      dayTaskCounts[dayId] = tasks.length;

      const subAt = typeof sub["submittedAt"] === "string" ? sub["submittedAt"] : null;
      if (subAt && (!lastSubmittedAt || subAt > lastSubmittedAt)) {
        lastSubmittedAt = subAt;
      }
      const revAt = typeof sub["reviewedAt"] === "string" ? sub["reviewedAt"] : null;
      if (revAt && (!lastReviewedAt || revAt > lastReviewedAt)) {
        lastReviewedAt = revAt;
      }
    }

    let submittedDays = 0;
    let verifiedDays = 0;
    let pendingReviewDays = 0;
    let rejectedDays = 0;
    let totalMulearnTasks = 0;

    for (const [dayId, status] of Object.entries(dayStatuses)) {
      submittedDays += 1;
      if (status === "verified") verifiedDays += 1;
      else if (status === "pending_review") pendingReviewDays += 1;
      else rejectedDays += 1;
      totalMulearnTasks += Math.max(0, dayTaskCounts[dayId] ?? 0);
    }

    const rawGoalStatus = gDoc?.["verificationStatus"];
    const goalStatus: GoalStatus | null =
      rawGoalStatus === "pending_review" ||
      rawGoalStatus === "approved" ||
      rawGoalStatus === "rejected"
        ? rawGoalStatus
        : null;

    payloads.push({
      uid,
      challengeId,
      enrollmentId,
      goalStatus,
      goalTitle: typeof gDoc?.["title"] === "string" ? gDoc["title"] : null,
      goalCategory: typeof gDoc?.["category"] === "string" ? gDoc["category"] : null,
      submittedDays,
      verifiedDays,
      pendingReviewDays,
      rejectedDays,
      totalMulearnTasks,
      dayStatuses,
      dayTaskCounts,
      lastSubmittedAt,
      lastReviewedAt,
      schemaVersion: PROGRESS_SCHEMA_VERSION,
      updatedAt: nowIso,
    });
  }

  console.log(
    `[backfill-progress] Prepared ${payloads.length} progress summary docs (${skipped} skipped).`
  );

  if (!apply) {
    console.log("[backfill-progress] Sample (first 3 payloads):");
    console.log(JSON.stringify(payloads.slice(0, 3), null, 2));
    console.log(
      "[backfill-progress] Dry-run complete. Re-run with --apply to write progress summaries."
    );
    return;
  }

  // Batched sequential/bounded writes (max 10 concurrent) to avoid burst contention
  const concurrency = 10;
  for (let i = 0; i < payloads.length; i += concurrency) {
    const chunk = payloads.slice(i, i + concurrency);
    await Promise.all(
      chunk.map((p) =>
        upsertDocument(target, `progress/${p.enrollmentId}`, p as unknown as Record<string, unknown>)
      )
    );
    written += chunk.length;
    if (written % 50 === 0 || written === payloads.length) {
      console.log(`[backfill-progress] Written ${written}/${payloads.length}`);
    }
  }

  console.log(
    `[backfill-progress] Backfill complete. Upserted ${written} progress summary documents.`
  );
}

main().catch((err) => {
  console.error("[backfill-progress] Failed:", err);
  process.exit(1);
});
