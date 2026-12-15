import "dotenv/config";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";

async function main() {
  const url = process.env.TURSO_DATABASE_URL || "file:./local-dev.db";
  const authToken = process.env.TURSO_AUTH_TOKEN;

  console.log(`Applying Drizzle migrations to ${url.startsWith("libsql://") ? "Turso remote" : url}...`);
  const client = createClient({ url, authToken });
  await client.execute("PRAGMA foreign_keys = ON;");
  const db = drizzle(client);
  await migrate(db, { migrationsFolder: "./drizzle" });
  console.log("Migrations applied successfully.");
  client.close();
}

main().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
