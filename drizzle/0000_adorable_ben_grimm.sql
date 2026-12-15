CREATE TABLE `announcements` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`author_id` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`priority` text DEFAULT 'normal' NOT NULL,
	`is_published` integer DEFAULT 1 NOT NULL,
	`published_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_announcements_challenge` ON `announcements` (`challenge_id`,`is_published`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_user_id` text,
	`action` text NOT NULL,
	`resource_type` text NOT NULL,
	`resource_id` text NOT NULL,
	`metadata_json` text,
	`correlation_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`actor_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `idx_audit_logs_created` ON `audit_logs` (`created_at`);--> statement-breakpoint
CREATE INDEX `idx_audit_logs_actor` ON `audit_logs` (`actor_user_id`);--> statement-breakpoint
CREATE TABLE `challenge_days` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`activity_date` text NOT NULL,
	`submission_open_at` text NOT NULL,
	`submission_close_at` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_challenge_days_challenge_day` ON `challenge_days` (`challenge_id`,`day_number`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_challenge_days_challenge_date` ON `challenge_days` (`challenge_id`,`activity_date`);--> statement-breakpoint
CREATE TABLE `challenge_incidents` (
	`id` text PRIMARY KEY NOT NULL,
	`challenge_id` text NOT NULL,
	`challenge_day_id` text,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`incident_start_at` text NOT NULL,
	`incident_end_at` text NOT NULL,
	`extended_close_at` text,
	`status` text DEFAULT 'recorded' NOT NULL,
	`approved_by` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`challenge_day_id`) REFERENCES `challenge_days`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`approved_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_challenge_incidents_challenge` ON `challenge_incidents` (`challenge_id`,`status`);--> statement-breakpoint
CREATE TABLE `challenges` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`activity_start_date` text,
	`activity_end_date` text,
	`duration_days` integer DEFAULT 30 NOT NULL,
	`timezone` text DEFAULT 'Asia/Kolkata' NOT NULL,
	`registration_open_at` text,
	`registration_close_at` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`required_hashtags_json` text NOT NULL,
	`config_json` text NOT NULL,
	`rules_locked_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_challenges_slug` ON `challenges` (`slug`);--> statement-breakpoint
CREATE INDEX `idx_challenges_status` ON `challenges` (`status`);--> statement-breakpoint
CREATE TABLE `enrollments` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`challenge_id` text NOT NULL,
	`enrollment_status` text DEFAULT 'active' NOT NULL,
	`enrolled_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`eligibility_status` text DEFAULT 'not_started' NOT NULL,
	`first_missed_day` integer,
	`disqualification_reason` text,
	`completed_at` text,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`challenge_id`) REFERENCES `challenges`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_enrollments_user_challenge` ON `enrollments` (`user_id`,`challenge_id`);--> statement-breakpoint
CREATE INDEX `idx_enrollments_challenge` ON `enrollments` (`challenge_id`);--> statement-breakpoint
CREATE INDEX `idx_enrollments_eligibility` ON `enrollments` (`challenge_id`,`eligibility_status`);--> statement-breakpoint
CREATE TABLE `evidence_files` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_user_id` text NOT NULL,
	`enrollment_id` text,
	`submission_id` text,
	`purpose` text NOT NULL,
	`r2_key` text NOT NULL,
	`mime_type` text NOT NULL,
	`original_filename` text NOT NULL,
	`file_size` integer NOT NULL,
	`upload_status` text DEFAULT 'pending' NOT NULL,
	`validation_status` text DEFAULT 'pending' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`expires_at` text,
	FOREIGN KEY (`owner_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_evidence_r2_key` ON `evidence_files` (`r2_key`);--> statement-breakpoint
CREATE INDEX `idx_evidence_owner` ON `evidence_files` (`owner_user_id`,`upload_status`);--> statement-breakpoint
CREATE INDEX `idx_evidence_submission` ON `evidence_files` (`submission_id`);--> statement-breakpoint
CREATE TABLE `idempotency_keys` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`operation` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`request_hash` text NOT NULL,
	`status` text NOT NULL,
	`response_status` integer,
	`response_body` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`expires_at` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_idempotency_user_op_key` ON `idempotency_keys` (`user_id`,`operation`,`idempotency_key`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`message` text NOT NULL,
	`resource_type` text,
	`resource_id` text,
	`dedup_key` text,
	`is_read` integer DEFAULT 0 NOT NULL,
	`read_at` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_notifications_read" CHECK("notifications"."is_read" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_notifications_user_dedup` ON `notifications` (`user_id`,`dedup_key`);--> statement-breakpoint
CREATE INDEX `idx_notifications_user_read` ON `notifications` (`user_id`,`is_read`,`created_at`);--> statement-breakpoint
CREATE TABLE `personal_goal_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`goal_id` text NOT NULL,
	`version` integer NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`description` text NOT NULL,
	`expected_outcome` text NOT NULL,
	`verification_status` text NOT NULL,
	`reviewer_remarks` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`goal_id`) REFERENCES `personal_goals`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_goal_revisions_goal` ON `personal_goal_revisions` (`goal_id`);--> statement-breakpoint
CREATE TABLE `personal_goals` (
	`id` text PRIMARY KEY NOT NULL,
	`enrollment_id` text NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`description` text NOT NULL,
	`expected_outcome` text NOT NULL,
	`verification_status` text DEFAULT 'pending_review' NOT NULL,
	`reviewer_id` text,
	`reviewer_remarks` text,
	`approved_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_personal_goals_status" CHECK("personal_goals"."verification_status" IN ('pending_review', 'approved', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_personal_goals_enrollment` ON `personal_goals` (`enrollment_id`);--> statement-breakpoint
CREATE INDEX `idx_personal_goals_status` ON `personal_goals` (`verification_status`);--> statement-breakpoint
CREATE TABLE `rate_limits` (
	`bucket_key` text PRIMARY KEY NOT NULL,
	`count` integer DEFAULT 0 NOT NULL,
	`reset_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `student_profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`department` text NOT NULL,
	`division` text NOT NULL,
	`academic_year` text,
	`mu_id` text NOT NULL,
	`normalized_mu_id` text NOT NULL,
	`linkedin_url` text NOT NULL,
	`profile_completed` integer DEFAULT 1 NOT NULL,
	`rules_acknowledged` integer DEFAULT 1 NOT NULL,
	`acknowledged_at` text NOT NULL,
	`policy_version` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "chk_student_profiles_completed" CHECK("student_profiles"."profile_completed" IN (0, 1)),
	CONSTRAINT "chk_student_profiles_ack" CHECK("student_profiles"."rules_acknowledged" IN (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_student_profiles_user_id` ON `student_profiles` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_student_profiles_normalized_mu_id` ON `student_profiles` (`normalized_mu_id`);--> statement-breakpoint
CREATE INDEX `idx_student_profiles_dept_div` ON `student_profiles` (`department`,`division`);--> statement-breakpoint
CREATE TABLE `submission_revisions` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`version` integer NOT NULL,
	`activity_description` text NOT NULL,
	`learning_summary` text,
	`linkedin_post_url` text NOT NULL,
	`declared_hashtags_json` text NOT NULL,
	`tasks_snapshot_json` text NOT NULL,
	`edited_by_user_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`edited_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_submission_revisions_sub` ON `submission_revisions` (`submission_id`);--> statement-breakpoint
CREATE TABLE `submission_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`submission_id` text NOT NULL,
	`title` text NOT NULL,
	`task_url` text,
	`description` text,
	`verification_note` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`submission_id`) REFERENCES `submissions`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_submission_tasks_sub` ON `submission_tasks` (`submission_id`);--> statement-breakpoint
CREATE TABLE `submissions` (
	`id` text PRIMARY KEY NOT NULL,
	`enrollment_id` text NOT NULL,
	`challenge_day_id` text NOT NULL,
	`day_number` integer NOT NULL,
	`activity_description` text NOT NULL,
	`learning_summary` text,
	`linkedin_post_url` text NOT NULL,
	`declared_hashtags_json` text NOT NULL,
	`additional_evidence_url` text,
	`verification_status` text DEFAULT 'pending_review' NOT NULL,
	`reviewer_id` text,
	`reviewer_remarks` text,
	`rejection_reason` text,
	`review_checklist_json` text,
	`submitted_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`last_edited_at` text,
	`reviewed_at` text,
	`version` integer DEFAULT 1 NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`challenge_day_id`) REFERENCES `challenge_days`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "chk_submissions_status" CHECK("submissions"."verification_status" IN ('pending_review', 'verified', 'rejected'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_submissions_enrollment_day` ON `submissions` (`enrollment_id`,`challenge_day_id`);--> statement-breakpoint
CREATE INDEX `idx_submissions_status_day` ON `submissions` (`verification_status`,`day_number`);--> statement-breakpoint
CREATE INDEX `idx_submissions_enrollment` ON `submissions` (`enrollment_id`,`day_number`);--> statement-breakpoint
CREATE INDEX `idx_submissions_linkedin_url` ON `submissions` (`linkedin_post_url`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`workos_user_id` text NOT NULL,
	`email` text NOT NULL,
	`normalized_email` text NOT NULL,
	`role` text DEFAULT 'user' NOT NULL,
	`full_name` text,
	`avatar_url` text,
	`onboarding_completed` integer DEFAULT 0 NOT NULL,
	`account_status` text DEFAULT 'active' NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`updated_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	CONSTRAINT "chk_users_role" CHECK("users"."role" IN ('user', 'admin')),
	CONSTRAINT "chk_users_onboarding" CHECK("users"."onboarding_completed" IN (0, 1)),
	CONSTRAINT "chk_users_status" CHECK("users"."account_status" IN ('active', 'disabled'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_users_workos_user_id` ON `users` (`workos_user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_users_normalized_email` ON `users` (`normalized_email`);--> statement-breakpoint
CREATE INDEX `idx_users_role` ON `users` (`role`);--> statement-breakpoint
CREATE TABLE `verification_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`enrollment_id` text NOT NULL,
	`reviewer_id` text NOT NULL,
	`decision` text NOT NULL,
	`remarks` text,
	`checklist_json` text,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	FOREIGN KEY (`enrollment_id`) REFERENCES `enrollments`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`reviewer_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE INDEX `idx_verification_logs_target` ON `verification_logs` (`target_type`,`target_id`);--> statement-breakpoint
CREATE INDEX `idx_verification_logs_reviewer` ON `verification_logs` (`reviewer_id`);