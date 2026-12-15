import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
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

async function main() {
  const url = process.env.TURSO_DATABASE_URL || "file:./local-dev.db";
  const authToken = process.env.TURSO_AUTH_TOKEN;
  const outDir = path.resolve(process.cwd(), "backups");
  fs.mkdirSync(outDir, { recursive: true });

  const client = createClient({ url, authToken });
  const snapshot: Record<string, unknown> = {
    exportedAt: new Date().toISOString(),
    sourceUrlRedacted: url.startsWith("libsql://") ? "turso-remote" : url,
    tables: {},
  };

  const tablesObj: Record<string, unknown[]> = {};
  for (const table of TABLES_IN_ORDER) {
    const result = await client.execute(`SELECT * FROM ${table};`);
    tablesObj[table] = result.rows.map((row) => ({ ...row }));
  }
  snapshot.tables = tablesObj;

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const jsonText = JSON.stringify(snapshot, null, 2);

  const encKey = process.env.BACKUP_ENCRYPTION_KEY;
  if (encKey) {
    const key = crypto.createHash("sha256").update(encKey).digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(jsonText, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    const outPath = path.join(outDir, `ument-backup-${stamp}.json.enc`);
    fs.writeFileSync(outPath, Buffer.concat([iv, tag, encrypted]));
    console.log(`Encrypted AES-256-GCM backup written to ${outPath}`);
  } else {
    const outPath = path.join(outDir, `ument-backup-${stamp}.json`);
    fs.writeFileSync(outPath, jsonText, "utf8");
    console.log(`Logical JSON backup written to ${outPath}`);
  }

  client.close();
}

main().catch((err) => {
  console.error("Backup failed:", err);
  process.exit(1);
});
