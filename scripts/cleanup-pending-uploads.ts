import "dotenv/config";
import { deleteBackblazeObject, getBackblazeConfig } from "../server/backblaze";
import { getFirebaseAdminDb } from "../server/firebase-admin";

/**
 * Manual cleanup utility for expired/abandoned Backblaze B2 pending upload reservations.
 *
 * Usage:
 *   Dry-run (default, read-only):
 *     npx tsx --tsconfig tsconfig.node.json scripts/cleanup-pending-uploads.ts
 *
 *   Apply deletions:
 *     npx tsx --tsconfig tsconfig.node.json scripts/cleanup-pending-uploads.ts --apply
 *
 *   Production safeguard:
 *     Requires BOTH --apply AND --allow-production when ENVIRONMENT=production.
 *
 * Safety invariant:
 *   NEVER deletes `validated` or `attached` student submission files.
 *   Only removes `pending` reservations whose `expiresAt` has passed by >15 minutes.
 */
async function main() {
  const apply = process.argv.includes("--apply");
  const allowProd = process.argv.includes("--allow-production");

  if (apply && process.env.ENVIRONMENT === "production" && !allowProd) {
    throw new Error(
      "Refusing to delete abandoned pending uploads in production without --apply --allow-production."
    );
  }

  const db = getFirebaseAdminDb(process.env);
  const b2Config = getBackblazeConfig(process.env);
  const cutoffMs = Date.now() - 15 * 60_000;

  const snap = await db
    .collection("evidence")
    .where("provider", "==", "backblaze-b2")
    .where("status", "==", "pending")
    .limit(500)
    .get();

  const expired = snap.docs.filter((docSnap) => {
    const raw = docSnap.data() as Record<string, unknown>;
    const exp = raw["expiresAt"];
    const expMs =
      exp && typeof exp === "object" && "toMillis" in exp
        ? (exp as { toMillis: () => number }).toMillis()
        : typeof exp === "string"
          ? Date.parse(exp)
          : 0;
    return expMs > 0 && expMs < cutoffMs;
  });

  console.log(
    `[cleanup-pending-uploads] Found ${expired.length} expired pending B2 uploads (mode: ${apply ? "APPLY" : "DRY-RUN"}).`
  );

  if (!apply) {
    for (const d of expired.slice(0, 10)) {
      const data = d.data() as Record<string, unknown>;
      console.log(`  - ${d.id}: ${String(data["objectKey"] ?? "")}`);
    }
    return;
  }

  let deleted = 0;
  for (const docSnap of expired) {
    const data = docSnap.data() as Record<string, unknown>;
    const objectKey = String(data["objectKey"] ?? "");
    if (objectKey) {
      await deleteBackblazeObject(b2Config, objectKey);
    }
    await docSnap.ref.update({
      status: "expired",
      updatedAt: new Date().toISOString(),
    });
    deleted += 1;
  }

  console.log(`[cleanup-pending-uploads] Cleaned up ${deleted} expired pending uploads.`);
}

main().catch((err) => {
  console.error("[cleanup-pending-uploads] Failed:", err);
  process.exit(1);
});
