export interface SubmissionDraft {
  activityDescription: string;
  learningSummary: string;
  linkedinPostUrl: string;
  declaredHashtagsText: string;
  tasks: Array<{ title: string; taskHashtag?: string; taskUrl: string; description: string }>;
  additionalEvidenceUrl: string;
  savedAt: string;
}

const PREFIX = "ument_draft_v1:";

function buildKey(userId: string, dayId: string): string {
  return `${PREFIX}${userId}:${dayId}`;
}

export function loadSubmissionDraft(userId: string, dayId: string): SubmissionDraft | null {
  try {
    const raw = window.localStorage.getItem(buildKey(userId, dayId));
    if (!raw) return null;
    return JSON.parse(raw) as SubmissionDraft;
  } catch {
    return null;
  }
}

export function saveSubmissionDraft(userId: string, dayId: string, draft: SubmissionDraft): void {
  try {
    window.localStorage.setItem(buildKey(userId, dayId), JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors safely
  }
}

export function clearSubmissionDraft(userId: string, dayId: string): void {
  try {
    window.localStorage.removeItem(buildKey(userId, dayId));
  } catch {
    // Ignore
  }
}

export function clearUserDrafts(userId: string): void {
  try {
    const prefix = `${PREFIX}${userId}:`;
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keys.push(k);
      }
    }
    for (const k of keys) {
      window.localStorage.removeItem(k);
    }
  } catch {
    // Ignore
  }
}
