import { sql } from "drizzle-orm";
import {
  sqliteTable,
  text,
  integer,
  uniqueIndex,
  index,
  check,
} from "drizzle-orm/sqlite-core";

export const users = sqliteTable(
  "users",
  {
    id: text("id").primaryKey().notNull(),
    workosUserId: text("workos_user_id").notNull(),
    email: text("email").notNull(),
    normalizedEmail: text("normalized_email").notNull(),
    role: text("role", { enum: ["user", "admin"] })
      .notNull()
      .default("user"),
    fullName: text("full_name"),
    avatarUrl: text("avatar_url"),
    onboardingCompleted: integer("onboarding_completed").notNull().default(0),
    accountStatus: text("account_status", { enum: ["active", "disabled"] })
      .notNull()
      .default("active"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_users_workos_user_id").on(table.workosUserId),
    uniqueIndex("uq_users_normalized_email").on(table.normalizedEmail),
    index("idx_users_role").on(table.role),
    check("chk_users_role", sql`${table.role} IN ('user', 'admin')`),
    check("chk_users_onboarding", sql`${table.onboardingCompleted} IN (0, 1)`),
    check("chk_users_status", sql`${table.accountStatus} IN ('active', 'disabled')`),
  ]
);

export const studentProfiles = sqliteTable(
  "student_profiles",
  {
    id: text("id").primaryKey().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    department: text("department").notNull(),
    division: text("division").notNull(),
    academicYear: text("academic_year"),
    muId: text("mu_id").notNull(),
    normalizedMuId: text("normalized_mu_id").notNull(),
    linkedinUrl: text("linkedin_url").notNull(),
    profileCompleted: integer("profile_completed").notNull().default(1),
    rulesAcknowledged: integer("rules_acknowledged").notNull().default(1),
    acknowledgedAt: text("acknowledged_at").notNull(),
    policyVersion: text("policy_version").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_student_profiles_user_id").on(table.userId),
    uniqueIndex("uq_student_profiles_normalized_mu_id").on(table.normalizedMuId),
    index("idx_student_profiles_dept_div").on(table.department, table.division),
    check("chk_student_profiles_completed", sql`${table.profileCompleted} IN (0, 1)`),
    check("chk_student_profiles_ack", sql`${table.rulesAcknowledged} IN (0, 1)`),
  ]
);

export const challenges = sqliteTable(
  "challenges",
  {
    id: text("id").primaryKey().notNull(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    activityStartDate: text("activity_start_date"),
    activityEndDate: text("activity_end_date"),
    durationDays: integer("duration_days").notNull().default(30),
    timezone: text("timezone").notNull().default("Asia/Kolkata"),
    registrationOpenAt: text("registration_open_at"),
    registrationCloseAt: text("registration_close_at"),
    status: text("status", {
      enum: [
        "draft",
        "registration_open",
        "registration_closed",
        "active",
        "verification",
        "completed",
        "archived",
      ],
    })
      .notNull()
      .default("draft"),
    requiredHashtagsJson: text("required_hashtags_json").notNull(),
    configJson: text("config_json").notNull(),
    rulesLockedAt: text("rules_locked_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_challenges_slug").on(table.slug),
    index("idx_challenges_status").on(table.status),
  ]
);

export const challengeDays = sqliteTable(
  "challenge_days",
  {
    id: text("id").primaryKey().notNull(),
    challengeId: text("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "restrict" }),
    dayNumber: integer("day_number").notNull(),
    activityDate: text("activity_date").notNull(),
    submissionOpenAt: text("submission_open_at").notNull(),
    submissionCloseAt: text("submission_close_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_challenge_days_challenge_day").on(table.challengeId, table.dayNumber),
    uniqueIndex("uq_challenge_days_challenge_date").on(table.challengeId, table.activityDate),
  ]
);

export const enrollments = sqliteTable(
  "enrollments",
  {
    id: text("id").primaryKey().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    challengeId: text("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "restrict" }),
    enrollmentStatus: text("enrollment_status", {
      enum: ["active", "withdrawn", "completed"],
    })
      .notNull()
      .default("active"),
    enrolledAt: text("enrolled_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    eligibilityStatus: text("eligibility_status").notNull().default("not_started"),
    firstMissedDay: integer("first_missed_day"),
    disqualificationReason: text("disqualification_reason"),
    completedAt: text("completed_at"),
  },
  (table) => [
    uniqueIndex("uq_enrollments_user_challenge").on(table.userId, table.challengeId),
    index("idx_enrollments_challenge").on(table.challengeId),
    index("idx_enrollments_eligibility").on(table.challengeId, table.eligibilityStatus),
  ]
);

export const personalGoals = sqliteTable(
  "personal_goals",
  {
    id: text("id").primaryKey().notNull(),
    enrollmentId: text("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    expectedOutcome: text("expected_outcome").notNull(),
    verificationStatus: text("verification_status", {
      enum: ["pending_review", "approved", "rejected"],
    })
      .notNull()
      .default("pending_review"),
    reviewerId: text("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    reviewerRemarks: text("reviewer_remarks"),
    approvedAt: text("approved_at"),
    version: integer("version").notNull().default(1),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_personal_goals_enrollment").on(table.enrollmentId),
    index("idx_personal_goals_status").on(table.verificationStatus),
    check(
      "chk_personal_goals_status",
      sql`${table.verificationStatus} IN ('pending_review', 'approved', 'rejected')`
    ),
  ]
);

export const personalGoalRevisions = sqliteTable(
  "personal_goal_revisions",
  {
    id: text("id").primaryKey().notNull(),
    goalId: text("goal_id")
      .notNull()
      .references(() => personalGoals.id, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    description: text("description").notNull(),
    expectedOutcome: text("expected_outcome").notNull(),
    verificationStatus: text("verification_status").notNull(),
    reviewerRemarks: text("reviewer_remarks"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_goal_revisions_goal").on(table.goalId)]
);

export const submissions = sqliteTable(
  "submissions",
  {
    id: text("id").primaryKey().notNull(),
    enrollmentId: text("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "restrict" }),
    challengeDayId: text("challenge_day_id")
      .notNull()
      .references(() => challengeDays.id, { onDelete: "restrict" }),
    dayNumber: integer("day_number").notNull(),
    activityDescription: text("activity_description").notNull(),
    learningSummary: text("learning_summary"),
    linkedinPostUrl: text("linkedin_post_url").notNull(),
    declaredHashtagsJson: text("declared_hashtags_json").notNull(),
    additionalEvidenceUrl: text("additional_evidence_url"),
    verificationStatus: text("verification_status", {
      enum: ["pending_review", "verified", "rejected"],
    })
      .notNull()
      .default("pending_review"),
    reviewerId: text("reviewer_id").references(() => users.id, { onDelete: "set null" }),
    reviewerRemarks: text("reviewer_remarks"),
    rejectionReason: text("rejection_reason"),
    reviewChecklistJson: text("review_checklist_json"),
    submittedAt: text("submitted_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    lastEditedAt: text("last_edited_at"),
    reviewedAt: text("reviewed_at"),
    version: integer("version").notNull().default(1),
  },
  (table) => [
    uniqueIndex("uq_submissions_enrollment_day").on(table.enrollmentId, table.challengeDayId),
    index("idx_submissions_status_day").on(table.verificationStatus, table.dayNumber),
    index("idx_submissions_enrollment").on(table.enrollmentId, table.dayNumber),
    index("idx_submissions_linkedin_url").on(table.linkedinPostUrl),
    check(
      "chk_submissions_status",
      sql`${table.verificationStatus} IN ('pending_review', 'verified', 'rejected')`
    ),
  ]
);

export const submissionTasks = sqliteTable(
  "submission_tasks",
  {
    id: text("id").primaryKey().notNull(),
    submissionId: text("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    taskUrl: text("task_url"),
    description: text("description"),
    verificationNote: text("verification_note"),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_submission_tasks_sub").on(table.submissionId)]
);

export const submissionRevisions = sqliteTable(
  "submission_revisions",
  {
    id: text("id").primaryKey().notNull(),
    submissionId: text("submission_id")
      .notNull()
      .references(() => submissions.id, { onDelete: "restrict" }),
    version: integer("version").notNull(),
    activityDescription: text("activity_description").notNull(),
    learningSummary: text("learning_summary"),
    linkedinPostUrl: text("linkedin_post_url").notNull(),
    declaredHashtagsJson: text("declared_hashtags_json").notNull(),
    tasksSnapshotJson: text("tasks_snapshot_json").notNull(),
    editedByUserId: text("edited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_submission_revisions_sub").on(table.submissionId)]
);

export const evidenceFiles = sqliteTable(
  "evidence_files",
  {
    id: text("id").primaryKey().notNull(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    enrollmentId: text("enrollment_id").references(() => enrollments.id, { onDelete: "restrict" }),
    submissionId: text("submission_id").references(() => submissions.id, { onDelete: "restrict" }),
    purpose: text("purpose", { enum: ["profile_avatar", "submission_evidence"] }).notNull(),
    r2Key: text("r2_key").notNull(),
    mimeType: text("mime_type").notNull(),
    originalFilename: text("original_filename").notNull(),
    fileSize: integer("file_size").notNull(),
    uploadStatus: text("upload_status", {
      enum: ["pending", "uploaded", "attached", "deleted"],
    })
      .notNull()
      .default("pending"),
    validationStatus: text("validation_status", {
      enum: ["pending", "valid", "rejected"],
    })
      .notNull()
      .default("pending"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    expiresAt: text("expires_at"),
  },
  (table) => [
    uniqueIndex("uq_evidence_r2_key").on(table.r2Key),
    index("idx_evidence_owner").on(table.ownerUserId, table.uploadStatus),
    index("idx_evidence_submission").on(table.submissionId),
  ]
);

export const verificationLogs = sqliteTable(
  "verification_logs",
  {
    id: text("id").primaryKey().notNull(),
    targetType: text("target_type", { enum: ["goal", "submission"] }).notNull(),
    targetId: text("target_id").notNull(),
    enrollmentId: text("enrollment_id")
      .notNull()
      .references(() => enrollments.id, { onDelete: "restrict" }),
    reviewerId: text("reviewer_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    decision: text("decision").notNull(),
    remarks: text("remarks"),
    checklistJson: text("checklist_json"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("idx_verification_logs_target").on(table.targetType, table.targetId),
    index("idx_verification_logs_reviewer").on(table.reviewerId),
  ]
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: text("id").primaryKey().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    message: text("message").notNull(),
    resourceType: text("resource_type"),
    resourceId: text("resource_id"),
    dedupKey: text("dedup_key"),
    isRead: integer("is_read").notNull().default(0),
    readAt: text("read_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    uniqueIndex("uq_notifications_user_dedup").on(table.userId, table.dedupKey),
    index("idx_notifications_user_read").on(table.userId, table.isRead, table.createdAt),
    check("chk_notifications_read", sql`${table.isRead} IN (0, 1)`),
  ]
);

export const auditLogs = sqliteTable(
  "audit_logs",
  {
    id: text("id").primaryKey().notNull(),
    actorUserId: text("actor_user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: text("resource_id").notNull(),
    metadataJson: text("metadata_json"),
    correlationId: text("correlation_id").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [
    index("idx_audit_logs_created").on(table.createdAt),
    index("idx_audit_logs_actor").on(table.actorUserId),
  ]
);

export const idempotencyKeys = sqliteTable(
  "idempotency_keys",
  {
    id: text("id").primaryKey().notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    operation: text("operation").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    requestHash: text("request_hash").notNull(),
    status: text("status", { enum: ["in_progress", "completed", "failed"] }).notNull(),
    responseStatus: integer("response_status"),
    responseBody: text("response_body"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
    expiresAt: text("expires_at").notNull(),
  },
  (table) => [
    uniqueIndex("uq_idempotency_user_op_key").on(
      table.userId,
      table.operation,
      table.idempotencyKey
    ),
  ]
);

export const announcements = sqliteTable(
  "announcements",
  {
    id: text("id").primaryKey().notNull(),
    challengeId: text("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "restrict" }),
    authorId: text("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    body: text("body").notNull(),
    priority: text("priority", { enum: ["normal", "important", "urgent"] })
      .notNull()
      .default("normal"),
    isPublished: integer("is_published").notNull().default(1),
    publishedAt: text("published_at"),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_announcements_challenge").on(table.challengeId, table.isPublished)]
);

export const challengeIncidents = sqliteTable(
  "challenge_incidents",
  {
    id: text("id").primaryKey().notNull(),
    challengeId: text("challenge_id")
      .notNull()
      .references(() => challenges.id, { onDelete: "restrict" }),
    challengeDayId: text("challenge_day_id").references(() => challengeDays.id, {
      onDelete: "restrict",
    }),
    title: text("title").notNull(),
    description: text("description").notNull(),
    incidentStartAt: text("incident_start_at").notNull(),
    incidentEndAt: text("incident_end_at").notNull(),
    extendedCloseAt: text("extended_close_at"),
    status: text("status", { enum: ["recorded", "approved_extension", "closed"] })
      .notNull()
      .default("recorded"),
    approvedBy: text("approved_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: text("created_at")
      .notNull()
      .default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("idx_challenge_incidents_challenge").on(table.challengeId, table.status)]
);

export const rateLimits = sqliteTable("rate_limits", {
  bucketKey: text("bucket_key").primaryKey().notNull(),
  count: integer("count").notNull().default(0),
  resetAt: integer("reset_at").notNull(),
});
