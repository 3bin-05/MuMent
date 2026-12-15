# µMENT — Incident Response & Deadline Outage Playbook

## 1. Service Disruption Matrix
- **WorkOS AuthKit Outage**: Public website remains accessible statically. Existing sessions with unexpired JWTs continue where JWKS keys are cached; `/login` displays provider outage status cleanly.
- **Turso Database Outage**: Public website and `/status` remain accessible. Student submission UI preserves unsent text in user-scoped local drafts (`ument_draft_v1:*`), never fakes confirmation, and returns `503 DATABASE_UNAVAILABLE` with correlation ID.
- **Cloudflare R2 Outage**: Optional supporting evidence uploads show a clear warning; students can still complete valid text + µLearn task + LinkedIn + hashtag submissions without losing eligibility.
- **Lost Submission Response**: Student retries with the same `Idempotency-Key`; the Worker returns the originally committed `201` result without duplicating records (even if the window closed milliseconds later).

## 2. Near-Midnight Outage & Auditable Exception Handling
If a verified platform outage occurs close to `00:00 IST`:
1. Coordinators verify outage telemetry via Cloudflare Worker logs (`request_id`), Turso dashboard, and `/api/health`.
2. Coordinators **never** silently reopen windows or manually alter student eligibility flags.
3. An administrator records an official incident via `/admin/settings` (`POST /api/admin/incidents`), specifying `incidentStartAt`, `incidentEndAt`, `challengeDayId`, and (if approved by µLearn SBC organizers) `extendedCloseAt`.
4. `getChallengeSchedule()` uses `MAX(submission_close_at, approved_incident.extended_close_at)` consistently across all dashboards and eligibility evaluations, with full audit attribution in `audit_logs`.
