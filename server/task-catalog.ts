import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createTaskCatalogLookup, type TaskCatalogData, type TaskCatalogLookup } from "../shared/task-catalog";
import { ApiError } from "../worker/lib/errors";

declare const __BUNDLED_TASK_CATALOG_JSON__: string | undefined;

let cachedLookup: TaskCatalogLookup | null = null;

/**
 * Loads and caches the authoritative official µLearn task catalog on the server.
 * Uses the esbuild-inlined catalog in production serverless bundles (zero fs/cwd dependency),
 * with safe filesystem fallback for local dev/tests.
 * Fails safely if missing, malformed, or unexpectedly empty — never allows unknown hashtags.
 */
export function getServerTaskCatalog(catalogPathOverride?: string): TaskCatalogLookup {
  if (cachedLookup && !catalogPathOverride) {
    return cachedLookup;
  }

  let parsed: TaskCatalogData;
  if (!catalogPathOverride && typeof __BUNDLED_TASK_CATALOG_JSON__ === "string") {
    try {
      parsed = JSON.parse(__BUNDLED_TASK_CATALOG_JSON__) as TaskCatalogData;
    } catch {
      throw new ApiError(
        500,
        "TASK_CATALOG_INVALID",
        "Bundled official µLearn task catalog is malformed."
      );
    }
  } else {
    const moduleDir = path.dirname(fileURLToPath(import.meta.url));
    const candidatePaths = catalogPathOverride
      ? [catalogPathOverride]
      : [
          path.resolve(process.cwd(), "shared/data/mulearn-task-catalog.json"),
          path.resolve(moduleDir, "../shared/data/mulearn-task-catalog.json"),
        ];

    const catalogPath = candidatePaths.find((p) => existsSync(p)) ?? candidatePaths[0]!;

    try {
      const raw = readFileSync(catalogPath, "utf8");
      parsed = JSON.parse(raw) as TaskCatalogData;
    } catch {
      throw new ApiError(
        500,
        "TASK_CATALOG_UNAVAILABLE",
        "Official µLearn task catalog is missing or unreadable. Contact µLearn SBC administrators."
      );
    }
  }

  let lookup: TaskCatalogLookup;
  try {
    lookup = createTaskCatalogLookup(parsed);
  } catch {
    throw new ApiError(
      500,
      "TASK_CATALOG_INVALID",
      "Official µLearn task catalog is malformed or empty. Submissions are paused safely."
    );
  }

  if (!catalogPathOverride) {
    cachedLookup = lookup;
  }
  return lookup;
}

export function resetServerTaskCatalogCache(): void {
  cachedLookup = null;
}

export function validateOfficialTaskHashtag(
  rawHashtag: string,
  catalogPathOverride?: string
): { canonicalHashtag: string; catalogVersion: string } {
  const catalog = getServerTaskCatalog(catalogPathOverride);
  const canonical = catalog.getCanonicalHashtag(rawHashtag);
  if (!canonical) {
    throw new ApiError(
      400,
      "INVALID_TASK_HASHTAG",
      "Invalid µLearn task hashtag. Select a valid task hashtag from the official µLearn task list."
    );
  }
  return { canonicalHashtag: canonical, catalogVersion: catalog.version };
}
