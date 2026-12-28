import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface TaskCatalogReport {
  sourceFile: string;
  sourceRows: number;
  uniqueHashtags: number;
  duplicatesRemoved: number;
  duplicateSamples: string[];
  deletedSkipped: number;
  malformedSkipped: number;
  malformedSamples: string[];
  caseCollisions: Array<{ normalized: string; values: string[] }>;
  hasUppercase: boolean;
  version: string;
}

export interface GeneratedTaskCatalog {
  version: string;
  sourceFile: string;
  generatedAt: string;
  stats: {
    sourceRows: number;
    uniqueHashtags: number;
    duplicatesRemoved: number;
    deletedSkipped: number;
    malformedSkipped: number;
    caseCollisions: number;
    hasUppercase: boolean;
  };
  hashtags: string[];
}

/**
 * Parses RFC-4180 style CSV lines safely, handling quoted fields and escaped quotes.
 */
function parseCsvRow(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (inQuotes) {
      if (ch === "\"") {
        if (line[i + 1] === "\"") {
          current += "\"";
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === "\"") {
      inQuotes = true;
    } else if (ch === ",") {
      fields.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  fields.push(current);
  return fields;
}

// Official µLearn task hashtags may contain '/', '(', ')', '.', '-', '_' (e.g. #cl-game-dev-1/20games, #cl-iot-led-simulate(c))
const VALID_HASHTAG_RE = /^#[^\s,#]{1,120}$/;

export function buildTaskCatalogFromCsv(
  csvText: string,
  sourceFile = "official-mulearn-tasks.csv"
): { catalog: GeneratedTaskCatalog; report: TaskCatalogReport } {
  // Strip UTF-8 BOM if present
  const cleaned = csvText.replace(/^\uFEFF/, "");
  const lines = cleaned.split(/\r?\n/);

  if (lines.length === 0 || !lines[0]?.trim()) {
    throw new Error("CSV file is empty or missing a header row.");
  }

  const headerFields = parseCsvRow(lines[0]).map((h) => h.trim());
  const hashtagColIndices = headerFields
    .map((h, idx) => ({ h: h.toLowerCase(), idx }))
    .filter(({ h }) => h === "hashtag" || h === "task hashtag" || h === "task_hashtag");

  if (hashtagColIndices.length !== 1) {
    throw new Error(
      `Could not unambiguously identify the Hashtag column (found ${hashtagColIndices.length} matches in headers: ${headerFields.filter(Boolean).join(", ")}).`
    );
  }

  const hashtagCol = hashtagColIndices[0]!.idx;
  const deletedAtCol = headerFields.findIndex((h) => h.toLowerCase() === "deleted at");

  let sourceRows = 0;
  let deletedSkipped = 0;
  let duplicatesRemoved = 0;
  let malformedSkipped = 0;
  const duplicateSamples: string[] = [];
  const malformedSamples: string[] = [];
  const exactSeen = new Set<string>();
  const lowerMap = new Map<string, Set<string>>();

  for (let i = 1; i < lines.length; i++) {
    const rawLine = lines[i] ?? "";
    if (!rawLine.trim()) continue;
    sourceRows++;

    const cols = parseCsvRow(rawLine);
    if (deletedAtCol >= 0 && (cols[deletedAtCol] ?? "").trim().length > 0) {
      deletedSkipped++;
      continue;
    }

    const rawTag = (cols[hashtagCol] ?? "").trim();
    if (!rawTag || !VALID_HASHTAG_RE.test(rawTag)) {
      malformedSkipped++;
      if (malformedSamples.length < 15) {
        malformedSamples.push(`line ${i + 1}: ${rawTag || "<empty>"}`);
      }
      continue;
    }

    if (exactSeen.has(rawTag)) {
      duplicatesRemoved++;
      if (duplicateSamples.length < 15) duplicateSamples.push(rawTag);
      continue;
    }
    exactSeen.add(rawTag);

    const lc = rawTag.toLowerCase();
    if (!lowerMap.has(lc)) lowerMap.set(lc, new Set());
    lowerMap.get(lc)!.add(rawTag);
  }

  const caseCollisions: Array<{ normalized: string; values: string[] }> = [];
  for (const [normalized, vals] of lowerMap.entries()) {
    if (vals.size > 1) {
      caseCollisions.push({ normalized, values: Array.from(vals).sort() });
    }
  }

  const hashtags = Array.from(exactSeen).sort((a, b) => a.localeCompare(b));
  if (hashtags.length === 0) {
    throw new Error("Official µLearn CSV yielded zero valid task hashtags.");
  }

  const hasUppercase = hashtags.some((tag) => tag !== tag.toLowerCase());
  const hashHex = createHash("sha256")
    .update(hashtags.join("\n"), "utf8")
    .digest("hex")
    .slice(0, 12);
  const version = `mulearn_${hashHex}`;

  const catalog: GeneratedTaskCatalog = {
    version,
    sourceFile,
    generatedAt: new Date().toISOString(),
    stats: {
      sourceRows,
      uniqueHashtags: hashtags.length,
      duplicatesRemoved,
      deletedSkipped,
      malformedSkipped,
      caseCollisions: caseCollisions.length,
      hasUppercase,
    },
    hashtags,
  };

  const report: TaskCatalogReport = {
    sourceFile,
    sourceRows,
    uniqueHashtags: hashtags.length,
    duplicatesRemoved,
    duplicateSamples,
    deletedSkipped,
    malformedSkipped,
    malformedSamples,
    caseCollisions,
    hasUppercase,
    version,
  };

  return { catalog, report };
}

const isCliRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCliRun) {
  const inputPath = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.resolve("data/official-mulearn-tasks.csv");
  const outputPath = process.argv[3]
    ? path.resolve(process.argv[3])
    : path.resolve("shared/data/mulearn-task-catalog.json");

  const csvText = readFileSync(inputPath, "utf8");
  const { catalog, report } = buildTaskCatalogFromCsv(csvText, path.basename(inputPath));

  mkdirSync(path.dirname(outputPath), { recursive: true });
  writeFileSync(outputPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");

  console.log("Generated official µLearn task catalog:");
  console.log(JSON.stringify(report, null, 2));
}
