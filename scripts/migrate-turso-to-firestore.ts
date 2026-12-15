import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { resolveFirestoreRestTarget, upsertDocument } from "./_firestore-rest";

interface LegacyExportSnapshot {
  users?: Array<{
    id: string;
    workos_user_id: string;
    email: string;
    normalized_email: string;
    full_name: string | null;
    avatar_url: string | null;
    account_status: "active" | "disabled";
    onboarding_completed: number | boolean;
    created_at: string;
    updated_at: string;
  }>;
  identityMap?: Record<string, string>; // legacyUserId -> verified Firebase UID
  studentProfiles?: Array<Record<string, unknown>>;
  enrollments?: Array<Record<string, unknown>>;
  personalGoals?: Array<Record<string, unknown>>;
  submissions?: Array<Record<string, unknown>>;
  verificationLogs?: Array<Record<string, unknown>>;
}

function parseArgs() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run") || !args.includes("--apply");
  const inputArg = args.find((a) => a.startsWith("--input="));
  const inputPath = inputArg ? inputArg.slice("--input=".length) : "";
  return { dryRun, inputPath };
}

async function main() {
  const { dryRun, inputPath } = parseArgs();

  if (!inputPath) {
    console.log(
      [
        "µMENT Legacy Turso -> Firestore Migration Tool",
        "Usage: npm run migrate:turso-to-firestore -- --input=<turso-export.json> [--dry-run | --apply]",
        "Note: Initial repository audit verified 0 production Turso records exist; this script is preserved for repeatable dry-run/production cutover safety.",
        "Security invariant: Every migrated user is always written with role='user'. Existing admins must be reviewed and manually promoted in Firebase Console.",
      ].join("\n")
    );
    return;
  }

  const fullPath = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Input snapshot not found: ${fullPath}`);
  }

  const snapshot = JSON.parse(fs.readFileSync(fullPath, "utf8")) as LegacyExportSnapshot;
  const identityMap = snapshot.identityMap ?? {};

  const summary = {
    sourceUsers: snapshot.users?.length ?? 0,
    mappedUsers: 0,
    skippedUnmappedUsers: 0,
    migratedProfiles: 0,
    migratedEnrollments: 0,
    migratedGoals: 0,
    migratedSubmissions: 0,
  };

  const target = dryRun ? null : await resolveFirestoreRestTarget();

  for (const legacyUser of snapshot.users ?? []) {
    const firebaseUid = identityMap[legacyUser.id];
    if (!firebaseUid) {
      summary.skippedUnmappedUsers += 1;
      console.warn(
        `Skipping legacy user ${legacyUser.id} (${legacyUser.normalized_email}) — no verified Firebase UID mapping provided.`
      );
      continue;
    }

    const doc = {
      uid: firebaseUid,
      email: legacyUser.email,
      normalizedEmail: legacyUser.normalized_email,
      displayName: legacyUser.full_name ?? "µMENT Participant",
      photoURL: legacyUser.avatar_url ?? null,
      // Strict Phase 4 rule: never import/assign admin roles from migration payloads.
      role: "user",
      accountStatus: legacyUser.account_status,
      onboardingCompleted: Boolean(legacyUser.onboarding_completed),
      legacyWorkosUserId: legacyUser.workos_user_id,
      createdAt: legacyUser.created_at,
      updatedAt: new Date().toISOString(),
    };

    if (target) {
      await upsertDocument(target, `users/${firebaseUid}`, doc);
    }
    summary.mappedUsers += 1;
  }

  console.log(dryRun ? "[DRY-RUN] Migration validation summary:" : "[APPLIED] Migration summary:", summary);
}

main().catch((err) => {
  console.error("Turso -> Firestore migration failed:", err);
  process.exit(1);
});
