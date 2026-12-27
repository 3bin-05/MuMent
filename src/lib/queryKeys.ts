export const queryKeys = {
  public: {
    challengeStatic: ["public", "challenge", "static"] as const,
    health: ["public", "health"] as const,
  },
  challenge: {
    all: ["challenge"] as const,
    schedule: (challengeId: string) => ["challenge", "schedule", challengeId] as const,
  },
  student: {
    all: (uid: string | null | undefined) => ["student", uid ?? "anonymous"] as const,
    profile: (uid: string | null | undefined) =>
      ["student", uid ?? "anonymous", "profile"] as const,
    progress: (uid: string | null | undefined, enrollmentId: string) =>
      ["student", uid ?? "anonymous", "progress", enrollmentId] as const,
    goal: (uid: string | null | undefined, enrollmentId: string) =>
      ["student", uid ?? "anonymous", "goal", enrollmentId] as const,
    submissions: (uid: string | null | undefined, enrollmentId: string) =>
      ["student", uid ?? "anonymous", "submissions", enrollmentId] as const,
    submissionDetail: (uid: string | null | undefined, submissionId: string) =>
      ["student", uid ?? "anonymous", "submission", submissionId] as const,
    notifications: (uid: string | null | undefined) =>
      ["student", uid ?? "anonymous", "notifications"] as const,
    announcements: (challengeId: string) =>
      ["student", "announcements", challengeId] as const,
    dashboard: (uid: string | null | undefined) =>
      ["student", uid ?? "anonymous", "dashboard"] as const,
  },
  admin: {
    all: ["admin"] as const,
    aggregates: (challengeId: string) => ["admin", "aggregates", challengeId] as const,
    overview: (challengeId: string) => ["admin", "overview", challengeId] as const,
    participants: (challengeId: string) => ["admin", "participants", challengeId] as const,
    participantDetail: (uid: string) => ["admin", "participant", uid] as const,
    goalsQueue: (statusFilter: string) => ["admin", "goals", statusFilter] as const,
    goalDetail: (goalId: string) => ["admin", "goal", goalId] as const,
    submissionsQueue: (statusFilter: string, dayFilter: string) =>
      ["admin", "submissions", statusFilter, dayFilter] as const,
    submissionDetail: (submissionId: string) => ["admin", "submission", submissionId] as const,
    announcements: (challengeId: string) => ["admin", "announcements", challengeId] as const,
    auditLogs: (maxRows: number) => ["admin", "audit", maxRows] as const,
    settings: (challengeId: string) => ["admin", "settings", challengeId] as const,
  },
} as const;

export const QUERY_STALE_TIMES = {
  /** Challenge schedule & static config rarely change during the 30-day cohort. */
  CHALLENGE_SCHEDULE: 30 * 60_000,
  /** Student profile edits are rare and directly update cache on mutation. */
  STUDENT_PROFILE: 10 * 60_000,
  /** Historical student submissions — refreshed on submit/edit or review signal. */
  STUDENT_SUBMISSIONS: 5 * 60_000,
  /** Student notifications — refreshed on unread badge increase or mark-read. */
  STUDENT_NOTIFICATIONS: 2 * 60_000,
  /** Published announcements — cached to avoid 1,000-client fan-out storms. */
  ANNOUNCEMENTS: 10 * 60_000,
  /** Personal goal — updated directly on create/revise or admin review signal. */
  PERSONAL_GOAL: 5 * 60_000,
  /** Shared admin participant aggregate snapshot (reused across Overview/Participants/Consistency/Eligibility/Reports). */
  ADMIN_AGGREGATES: 2 * 60_000,
  /** Admin pending queues — short freshness period for active review workflows. */
  ADMIN_QUEUE: 60_000,
  /** Admin audit logs & settings. */
  ADMIN_AUDIT: 2 * 60_000,
} as const;

export const QUERY_GC_TIMES = {
  DEFAULT: 15 * 60_000,
  LONG: 60 * 60_000,
} as const;
