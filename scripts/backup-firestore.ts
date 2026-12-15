import "dotenv/config";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { listCollectionDocuments, resolveFirestoreRestTarget, upsertDocument } from "./_firestore-rest";

const COLLECTIONS = [
  "users",
  "studentProfiles",
  "challenges",
  "enrollments",
  "personalGoals",
  "submissions",
  "progress",
  "evidence",
  "verificationLogs",
  "auditLogs",
  "announcements",
  "challengeIncidents",
] as const;

interface BackupPayload {
  version: 1;
  exportedAtIso: string;
  projectId: string;
  collections: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
  subcollections: {
    challengeDays: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
    notifications: Record<string, Array<{ id: string; data: Record<string, unknown> }>>;
  };
}

function deriveAesKey(passphrase: string): Buffer {
  return crypto.scryptSync(passphrase, "ument-firestore-backup-salt-v1", 32);
}

function encryptJson(plaintext: string, passphrase: string): string {
  const iv = crypto.randomBytes(12);
  const key = deriveAesKey(passphrase);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return JSON.stringify({
    alg: "aes-256-gcm",
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: encrypted.toString("base64"),
  });
}

function decryptJson(raw: string, passphrase: string): string {
  const parsed = JSON.parse(raw) as {
    alg: string;
    iv: string;
    tag: string;
    ciphertext: string;
  };
  if (parsed.alg !== "aes-256-gcm") {
    throw new Error(`Unsupported encryption algorithm: ${parsed.alg}`);
  }
  const key = deriveAesKey(passphrase);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(parsed.iv, "base64"));
  decipher.setAuthTag(Buffer.from(parsed.tag, "base64"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(parsed.ciphertext, "base64")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

async function runExport(outputPath?: string) {
  const target = await resolveFirestoreRestTarget();
  const payload: BackupPayload = {
    version: 1,
    exportedAtIso: new Date().toISOString(),
    projectId: target.projectId,
    collections: {},
    subcollections: {
      challengeDays: {},
      notifications: {},
    },
  };

  for (const col of COLLECTIONS) {
    payload.collections[col] = await listCollectionDocuments(target, col);
  }

  for (const ch of payload.collections.challenges ?? []) {
    payload.subcollections.challengeDays[ch.id] = await listCollectionDocuments(
      target,
      `challenges/${ch.id}/days`
    );
  }

  for (const usr of payload.collections.users ?? []) {
    payload.subcollections.notifications[usr.id] = await listCollectionDocuments(
      target,
      `notifications/${usr.id}/items`
    );
  }

  const serialized = JSON.stringify(payload, null, 2);
  const encKey = process.env.BACKUP_ENCRYPTION_KEY;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const defaultOut = path.resolve(
    process.cwd(),
    `backups/firestore-backup-${stamp}${encKey ? ".enc.json" : ".json"}`
  );
  const finalOut = outputPath ? path.resolve(process.cwd(), outputPath) : defaultOut;
  fs.mkdirSync(path.dirname(finalOut), { recursive: true });

  const contents = encKey ? encryptJson(serialized, encKey) : serialized;
  fs.writeFileSync(finalOut, contents, "utf8");

  const counts = Object.fromEntries(
    Object.entries(payload.collections).map(([k, v]) => [k, v.length])
  );
  console.log(`Firestore backup saved to ${finalOut}`);
  console.log("Document counts:", counts);
}

async function runRestore(inputPath: string) {
  if (!inputPath || !fs.existsSync(inputPath)) {
    throw new Error(`Backup file not found: ${inputPath}`);
  }
  const raw = fs.readFileSync(inputPath, "utf8");
  const parsedProbe = JSON.parse(raw) as { alg?: string };
  let plaintext = raw;
  if (parsedProbe.alg === "aes-256-gcm") {
    const encKey = process.env.BACKUP_ENCRYPTION_KEY;
    if (!encKey) {
      throw new Error("BACKUP_ENCRYPTION_KEY is required to decrypt an encrypted backup archive.");
    }
    plaintext = decryptJson(raw, encKey);
  }

  const payload = JSON.parse(plaintext) as BackupPayload;
  const target = await resolveFirestoreRestTarget();

  if (process.env.ENVIRONMENT === "production" && !process.argv.includes("--confirm-restore")) {
    throw new Error("Production restore requires explicit --confirm-restore flag.");
  }

  let restoredCount = 0;
  for (const [col, docs] of Object.entries(payload.collections)) {
    for (const doc of docs) {
      await upsertDocument(target, `${col}/${doc.id}`, doc.data);
      restoredCount += 1;
    }
  }
  for (const [chId, docs] of Object.entries(payload.subcollections.challengeDays)) {
    for (const doc of docs) {
      await upsertDocument(target, `challenges/${chId}/days/${doc.id}`, doc.data);
      restoredCount += 1;
    }
  }
  for (const [uid, docs] of Object.entries(payload.subcollections.notifications)) {
    for (const doc of docs) {
      await upsertDocument(target, `notifications/${uid}/items/${doc.id}`, doc.data);
      restoredCount += 1;
    }
  }

  console.log(`Restored ${restoredCount} Firestore documents into project "${target.projectId}".`);
}

async function main() {
  const mode = process.argv[2] ?? "export";
  const argPath = process.argv[3];
  if (mode === "export") {
    await runExport(argPath);
  } else if (mode === "restore") {
    if (!argPath) throw new Error("Usage: backup-firestore.ts restore <path-to-backup>");
    await runRestore(argPath);
  } else {
    throw new Error(`Unknown mode "${mode}". Use "export" or "restore".`);
  }
}

main().catch((err) => {
  console.error("Backup script failed:", err);
  process.exit(1);
});
