import fs from "node:fs";
import path from "node:path";

const FORBIDDEN_PATTERNS = [
  "CLOUDINARY_API_SECRET",
  "FIREBASE_PRIVATE_KEY",
  "FIREBASE_CLIENT_EMAIL",
  "BEGIN PRIVATE KEY",
  "B2_APPLICATION_KEY",
  "B2_KEY_ID",
  "firebase-admin",
  "@aws-sdk/client-s3",
  "s3-request-presigner",
  "TURSO_AUTH_TOKEN",
  "TURSO_DATABASE_URL",
  "WORKOS_API_KEY",
  "R2_SECRET_ACCESS_KEY",
  "R2_ACCESS_KEY_ID",
  "TURNSTILE_SECRET_KEY",
  "CLOUDFLARE_API_TOKEN",
  "DEV_JWT_SECRET",
  "libsql://",
  "sk_live_",
  "sk_test_",
];

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(js|mjs|html|css)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function main() {
  const distDir = path.resolve(process.cwd(), "dist");
  if (!fs.existsSync(distDir)) {
    throw new Error("dist/ does not exist. Run npm run build first.");
  }

  const files = walkFiles(distDir);
  const violations: string[] = [];

  for (const file of files) {
    const content = fs.readFileSync(file, "utf8");
    for (const pattern of FORBIDDEN_PATTERNS) {
      if (content.includes(pattern)) {
        violations.push(`${path.relative(distDir, file)} contains forbidden pattern: ${pattern}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error("Bundle secret check FAILED:");
    for (const v of violations) console.error(` - ${v}`);
    process.exit(1);
  }

  console.log(`Bundle secret check passed (${files.length} built assets scanned, 0 secret leaks).`);
}

main();
