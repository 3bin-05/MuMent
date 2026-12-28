export interface TaskCatalogData {
  version: string;
  sourceFile?: string;
  generatedAt?: string;
  stats?: {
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

export interface TaskCatalogLookup {
  version: string;
  count: number;
  caseInsensitive: boolean;
  hashtags: string[];
  isValidHashtag: (value: string) => boolean;
  getCanonicalHashtag: (value: string) => string | null;
  searchHashtags: (query: string, limit?: number) => string[];
}

/**
 * Builds an O(1) lookup and bounded suggestion helper from the official generated CSV catalog.
 * Case-insensitive matching is enabled ONLY when the catalog has zero case collisions.
 */
export function createTaskCatalogLookup(catalog: TaskCatalogData): TaskCatalogLookup {
  if (!catalog || !Array.isArray(catalog.hashtags) || catalog.hashtags.length === 0) {
    throw new Error("Official µLearn task catalog is missing or empty.");
  }

  const exactSet = new Set<string>();
  const lowerMap = new Map<string, string>();
  let hasCaseCollision = false;

  for (const raw of catalog.hashtags) {
    const tag = String(raw).trim();
    if (!tag.startsWith("#")) continue;
    exactSet.add(tag);
    const lc = tag.toLowerCase();
    if (lowerMap.has(lc) && lowerMap.get(lc) !== tag) {
      hasCaseCollision = true;
    } else {
      lowerMap.set(lc, tag);
    }
  }

  const caseInsensitive = !hasCaseCollision;
  const hashtags = Array.from(exactSet);

  const getCanonicalHashtag = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (exactSet.has(trimmed)) return trimmed;
    if (caseInsensitive) {
      return lowerMap.get(trimmed.toLowerCase()) ?? null;
    }
    return null;
  };

  const isValidHashtag = (value: string): boolean => getCanonicalHashtag(value) !== null;

  const searchHashtags = (query: string, limit = 15): string[] => {
    const q = query.trim().toLowerCase();
    const max = Math.max(1, Math.min(limit, 50));
    if (!q) return hashtags.slice(0, max);

    const qNoHash = q.startsWith("#") ? q.slice(1) : q;
    const prefixMatches: string[] = [];
    const containsMatches: string[] = [];

    for (const tag of hashtags) {
      const lc = tag.toLowerCase();
      if (lc.startsWith(q) || lc.startsWith(`#${qNoHash}`)) {
        prefixMatches.push(tag);
      } else if (lc.includes(qNoHash)) {
        containsMatches.push(tag);
      }
      if (prefixMatches.length >= max) break;
    }

    if (prefixMatches.length >= max) {
      return prefixMatches.slice(0, max);
    }
    return [...prefixMatches, ...containsMatches].slice(0, max);
  };

  return {
    version: catalog.version,
    count: hashtags.length,
    caseInsensitive,
    hashtags,
    isValidHashtag,
    getCanonicalHashtag,
    searchHashtags,
  };
}
