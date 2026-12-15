# µMENT — Database Schema & Entity Relationship Design

Database Engine: **Turso (libSQL / SQLite)** managed via **Drizzle ORM** (`drizzle-orm/sqlite-core`) and versioned SQL migrations (`drizzle/`).
Foreign-key enforcement (`PRAGMA foreign_keys = ON`) is enabled on every database connection.

## Entity Relationship Summary

```text
users (1) ────────── (0..1) student_profiles
  │
  └──── (0..N) enrollments (N) ──── (1) challenges
                  │                      │
                  │                 (1..N) challenge_days
                  │
                  ├──── (0..N) personal_goals ──── (0..N) personal_goal_revisions
                  │
                  └──── (0..N) submissions (N) ──── (1) challenge_days
                                 │
                                 ├──── (1..N) submission_tasks
                                 ├──── (0..N) submission_revisions
                                 ├──── (0..N) evidence_files
                                 └──── (0..N) verification_logs

users ──── (0..N) notifications
users ──── (0..N) audit_logs
users ──── (0..N) idempotency_keys
users ──── (0..N) announcements
challenges ──── (0..N) challenge_incidents
```

## Core Tables & Constraints
1. `users`: `id` (PK), `workos_user_id` (UQ), `email`, `normalized_email` (UQ), `role` (`CHECK (role IN ('user', 'admin')) DEFAULT 'user'`), `full_name`, `avatar_url`, `onboarding_completed`, `account_status` (`'active' | 'disabled'`), timestamps.
2. `student_profiles`: `id` (PK), `user_id` (PK/UQ FK -> `users.id`), `department`, `division`, `academic_year`, `mu_id` (UQ), `normalized_mu_id` (UQ), `linkedin_url`, `profile_completed`, `rules_acknowledged`, `acknowledged_at`, `policy_version`, timestamps.
3. `challenges`: `id` (PK), `slug` (UQ), `name`, `description`, `activity_start_date` (YYYY-MM-DD IST), `activity_end_date`, `duration_days` (default 30), `timezone` (default `'Asia/Kolkata'`), `registration_open_at`, `registration_close_at`, `status`, `required_hashtags_json`, `config_json`, `rules_locked_at`, timestamps.
4. `challenge_days`: `id` (PK), `challenge_id` (FK), `day_number`, `activity_date` (YYYY-MM-DD IST), `submission_open_at` (UTC ISO), `submission_close_at` (UTC ISO), `UNIQUE(challenge_id, day_number)`.
5. `enrollments`: `id` (PK), `user_id` (FK), `challenge_id` (FK), `status`, `enrolled_at`, `eligibility_status`, `first_missed_day`, `disqualification_reason`, `completed_at`, `UNIQUE(user_id, challenge_id)`.
6. `personal_goals`: `id` (PK), `enrollment_id` (UQ FK -> `enrollments.id`), `title`, `category`, `description`, `expected_outcome`, `verification_status`, `reviewer_id` (FK -> `users.id`), `reviewer_remarks`, `approved_at`, `version`, timestamps.
7. `personal_goal_revisions`: `id` (PK), `goal_id` (FK), `version`, `title`, `category`, `description`, `expected_outcome`, `verification_status`, `reviewer_remarks`, `created_at`.
8. `submissions`: `id` (PK), `enrollment_id` (FK), `challenge_day_id` (FK), `day_number`, `activity_description`, `learning_summary`, `linkedin_post_url`, `declared_hashtags_json`, `additional_evidence_url`, `verification_status`, `reviewer_id`, `reviewer_remarks`, `rejection_reason`, `review_checklist_json`, `submitted_at`, `last_edited_at`, `reviewed_at`, `version`, `UNIQUE(enrollment_id, challenge_day_id)`.
9. `submission_tasks`: `id` (PK), `submission_id` (FK), `title`, `task_url`, `description`, `verification_note`, `sort_order`, `created_at`.
10. `submission_revisions`: `id` (PK), `submission_id` (FK), `version`, `activity_description`, `learning_summary`, `linkedin_post_url`, `declared_hashtags_json`, `tasks_snapshot_json`, `edited_by`, `created_at`.
11. `evidence_files`: `id` (PK), `owner_user_id` (FK), `enrollment_id` (FK), `submission_id` (FK nullable until linked), `purpose` (`'profile_avatar' | 'submission_evidence'`), `r2_key` (UQ), `mime_type`, `original_filename`, `file_size`, `upload_status` (`'pending' | 'uploaded' | 'attached' | 'deleted'`), `validation_status`, `created_at`, `expires_at`.
12. `verification_logs`: `id` (PK), `target_type` (`'goal' | 'submission'`), `target_id`, `enrollment_id` (FK), `reviewer_id` (FK), `decision`, `remarks`, `checklist_json`, `created_at`.
13. `notifications`: `id` (PK), `user_id` (FK), `type`, `title`, `message`, `resource_type`, `resource_id`, `dedup_key` (UQ per user via `UNIQUE(user_id, dedup_key)` where non-null), `is_read`, `read_at`, `created_at`.
14. `audit_logs`: `id` (PK), `actor_user_id` (FK nullable), `action`, `resource_type`, `resource_id`, `metadata_json`, `correlation_id`, `created_at`.
15. `idempotency_keys`: `id` (PK), `user_id` (FK), `operation`, `idempotency_key`, `request_hash`, `status` (`'in_progress' | 'completed' | 'failed'`), `response_status`, `response_body`, `created_at`, `expires_at`, `UNIQUE(user_id, operation, idempotency_key)`.
16. `announcements`: `id` (PK), `challenge_id` (FK), `author_id` (FK), `title`, `body`, `priority`, `is_published`, `published_at`, `created_at`.
17. `challenge_incidents`: `id` (PK), `challenge_id` (FK), `challenge_day_id` (FK nullable), `title`, `description`, `incident_start_at`, `incident_end_at`, `extended_close_at`, `status`, `approved_by` (FK), `created_at`.
18. `rate_limits`: `bucket_key` (PK), `count`, `reset_at` (for shared serverless rate limiting across Worker isolates).
