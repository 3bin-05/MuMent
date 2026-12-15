import { defineConfig } from "drizzle-kit";
import * as dotenv from "dotenv";

dotenv.config({ path: ".dev.vars" });
dotenv.config({ path: ".env" });

export default defineConfig({
  schema: "./shared/database/schema.ts",
  out: "./drizzle",
  dialect: "turso",
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL || "file:./local-dev.db",
    authToken: process.env.TURSO_AUTH_TOKEN,
  },
});
