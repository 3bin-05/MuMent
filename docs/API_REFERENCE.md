# µMENT — API Reference

All API routes live under `/api/*` and are executed by the Cloudflare Worker (`worker/index.ts`, fail-closed via `run_worker_first`). Protected endpoints require `Authorization: Bearer <workos-access-token>`.

## Public Endpoints
- `GET /api/health` — Returns service health (`200` operational, `503` if Turso unreachable).
- `GET /api/challenge` — Returns public challenge configuration, required hashtags, and precomputed IST schedule.
- `POST /api/dev-token` — Local dev/test isolation only (`ENVIRONMENT=development|test` + `ENABLE_DEV_AUTH_BYPASS=true`). Returns `404` in production.

## Student & Identity Endpoints
- `GET /api/me` — Verifies JWT, resolves/creates user (`role = 'user'` on first login, preserves existing `role`), returns `AppUser`, `studentProfile`, `challenge`, `goal`, `unreadNotificationCount`.
- `POST /api/register` — Completes 4-step student onboarding (`onboardingRegistrationSchema.strict()`). Rejects `role` injection (`400`). Enforces unique `normalized_mu_id`.
- `PATCH /api/me` — Updates allowlisted profile fields (`fullName`, `department`, `division`, `academicYear`, `linkedinUrl`, `avatarEvidenceId`). Rate limit: 5/min/user.
- `GET /api/student/dashboard` — Consolidated dashboard payload (consistency metrics, active/next window, goal, recent submissions, notifications, announcements).
- `GET /api/goals` — Returns personal goal and revision history.
- `POST /api/goals` — Creates personal goal (`pending_review`).
- `PATCH /api/goals/:id` — Updates non-locked personal goal and resets to `pending_review`.
- `GET /api/submissions` — Lists authenticated student's submissions with tasks and evidence metadata.
- `POST /api/submissions` — Atomic daily submission. Requires `Idempotency-Key` header, approved goal, open `[openAt, closeAt)` IST window, >=1 µLearn task, valid LinkedIn URL, all required hashtags. Rate limit: 10/min/user.
- `GET /api/submissions/:id` — Owner-checked submission detail + revisions + verification logs.
- `PATCH /api/submissions/:id` — Permitted in-window edit with optimistic `version` check and `submission_revisions` snapshot.
- `GET /api/notifications` — Student's notifications and published announcements.
- `PATCH /api/notifications/:id` — Marks own notification as read.

## Evidence Endpoints (Private R2)
- `POST /api/evidence/authorize` — Authorizes randomized R2 upload (`profile_avatar` <= 500 KB; `submission_evidence` <= 1 MB image / 2 MB PDF). Rate limit: 5/min/user.
- `PUT /api/evidence/upload/:id` — Validates ownership, expiry, MIME, size, and file magic bytes before writing to `R2_BUCKET`.
- `POST /api/evidence/complete` — Verifies object existence via `R2_BUCKET.head()`.
- `GET /api/evidence/:id` — Owner or Turso-verified `admin` only. Streams private file with `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- `DELETE /api/evidence/:id` — Deletes unattached evidence owned by caller.

## Administrator Endpoints (Turso `role = 'admin'` enforced per request)
- `GET /api/admin/overview` — Aggregated programme metrics, daily trends, department breakdown.
- `GET /api/admin/participants` — Paginated, searchable, filterable participant directory.
- `GET /api/admin/participants/:id` — Individual 30-day participant journey (no role-editing controls).
- `GET /api/admin/goals`, `GET /api/admin/goals/:id`, `PATCH /api/admin/goals/:id` — Goal verification queue & decision with optimistic `version` check.
- `GET /api/admin/submissions`, `GET /api/admin/submissions/:id`, `PATCH /api/admin/submissions/:id` — Submission verification queue, suspicious flags, checklist, optimistic `version` check.
- `GET /api/admin/consistency` — Categorized consistency buckets.
- `GET /api/admin/eligibility` — Categorized completion & disqualification reports.
- `GET /api/admin/reports` — 9 structured programme reports including IBS Software eligibility.
- `GET /api/admin/export` — Bounded paginated JSON export with formula sanitization (`admin_export` rate limit: 2/min/admin).
- `GET /api/admin/settings`, `PATCH /api/admin/settings` — Challenge configuration & schedule sync (locks core rules once active).
- `POST /api/admin/incidents` — Auditable incident & deadline extension log.
- `GET /api/admin/audit` — Paginated administrative audit logs.
- `GET /api/admin/announcements`, `POST /api/admin/announcements` — Announcements manager.

## Prohibited Endpoints (Not Implemented)
`/api/admin/create-admin`, `/api/admin/promote`, `/api/admin/demote`, `/api/users/:id/role`, `/api/admin/users/:id/role`, `/api/admin/invite`.
