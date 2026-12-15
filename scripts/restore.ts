import "dotenv/config";
import fs from "node:fs";
import crypto from "node:crypto";
import { createClient } from "@libsql/client";

const TABLES_IN_ORDER = [
  "users",
  "student_profiles",
  "challenges",
  "challenge_days",
  "enrollments",
  "personal_goals",
  "personal_goal_revisions",
  "submissions",
  "submission_tasks",
  "submission_revisions",
  "evidence_files",
  "verification_logs",
  "notifications",
  "audit_logs",
  "idempotency_keys",
  "announcements",
  "challenge_incidents",
] as const;

function readBackupPayload(filePath: string): { tables: Record<string, Array<Record<string, unknown>>> } {
  const raw = fs.readFileSync(filePath);
  if (filePath.endsWith(".enc")) {
    const encKey = process.env.BACKUP_ENCRYPTION_KEY;
    if (!encKey) {
      throw new Error("BACKUP_ENCRYPTION_KEY is required to decrypt .enc backup files.");
    }
    const key = crypto.createHash("sha256").update(encKey).digest();
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const ciphertext = raw.subarray(28);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    return JSON.parse(plaintext);
  }
  return JSON.parse(raw.toString("utf8"));
}

async function main() {
  const backupFile = process.argv[2];
  if (!backupFile) {
    throw new Error("Usage: tsx scripts/restore.ts <path-to-backup.json|.enc>");
  }

  const url = process.env.RESTORE_DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:./local-restore-test.db";
  const authToken = process.env.RESTORE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;

  const payload = readBackupPayload(backupFile);
  const client = createClient({ url, authToken });
  await client.execute("PRAGMA foreign_keys = OFF;");

  for (const table of [...TABLES_IN_ORDER].reverse()) {
    await client.execute(`DELETE FROM ${table};`);
  }

  for (const table of TABLES_IN_ORDER) {
    const rows = payload.tables[table] ?? [];
    for (const row of rows) {
      const cols = Object.keys(row);
      if (cols.length === 0) continue;
      const placeholders = cols.map(() => "?").join(", ");
      const values = cols.map((c) => row[c] ?? null);
      await client.execute({
        sql: `INSERT INTO ${table} (${cols.join(", ")}) VALUES (${placeholders});`,
        args: values as Array<string | number | null>,
      });
    }
  }

  await client.execute("PRAGMA foreign_keys = ON;");
  const userCount = await client.execute("SELECT COUNT(*) as c FROM users;");
  const subCount = await client.execute("SELECT COUNT(*) as c FROM submissions;");
  console.log(
    `Restore completed to ${url}. Verified users=${userCount.rows[0]?.["c"]}, submissions=${subCount.rows[0]?.["c"]}.`
  );
  client.close();
}

main().catch((err) => {
  console.error("Restore failed:", err);
  process.exit(1);
});
