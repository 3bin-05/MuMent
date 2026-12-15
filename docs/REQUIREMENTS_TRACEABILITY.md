# µMENT — Requirements Traceability Matrix

| ID | Source | Requirement | Implementation Target | Verification |
|---|---|---|---|---|
| REQ-01 | Master §2 & PRD §1 | Branding as µMENT, µLearn SBC, AUDERE ’26, SBCE; no fabricated dates/claims | Public pages, header/footer, configurable challenge record | E2E + UI inspection |
| REQ-02 | Master §6.1 | Public website (12 routes + 404) accessible without auth & resilient to DB/Auth outage | `src/pages/public/*`, static Worker asset delivery | Playwright + outage test |
| REQ-03 | Master Phase 4 | WorkOS AuthKit Google OAuth; strictly `user` & `admin` roles; default `user`; manual Turso promotion only; role preservation | `worker/lib/auth.ts`, `shared/database/schema.ts`, `docs/ADMIN_PROVISIONING.md` | 15 mandatory role/auth tests |
| REQ-04 | Master Phase 5 | 17+ Turso tables, Drizzle migrations, FK enforcement, unique constraints, indexes | `shared/database/schema.ts`, `drizzle/*` | Integration & migration tests |
| REQ-05 | Master Phase 6 & PRD §4.1 | Student 4-step onboarding (details, µ-ID, LinkedIn, R2/OAuth avatar, rules acknowledgement) + rich private profile | `/onboarding`, `/student/profile`, `/api/register`, `/api/me` | Integration + E2E |
| REQ-06 | Master Phase 7 & PRD §4.2 | Challenge lifecycle, IST schedule, personal goal creation, admin approval gate enforced server-side | `/student/goal`, `/admin/goals`, `/api/goals*`, `/api/admin/goals*` | Unit + Integration + E2E |
| REQ-07 | Master Phase 8 & PRD §4.3 | Next-day `[00:00 IST, next 00:00 IST)` windows, Day 30->31, mandatory personal activity + >=1 µLearn task + LinkedIn + hashtags, atomic + idempotent writes, drafts | `/student/submit`, `shared/challenge-time.ts`, `/api/submissions*` | Unit + concurrency + E2E |
| REQ-08 | Master Phase 8.6-8.7 | Strict 30-day uninterrupted streak, broken-streak respectful UX, preserved history, configurable continued participation | `shared/eligibility.ts`, Student dashboard & calendar | Unit + E2E |
| REQ-09 | Master Phase 9 & PRD §4.4-4.5 | Consolidated student dashboard, 30-day interactive calendar, live countdown, TanStack Query caching | `/student/dashboard`, `/student/calendar`, `/api/student/dashboard` | Component + E2E |
| REQ-10 | Master Phase 10 & PRD §4.6 | Admin portal (overview, Recharts analytics, paginated/debounced directory, individual 30-day view, consistency buckets) | `/admin/*`, `/api/admin/*` | Integration + E2E |
| REQ-11 | Master Phase 11 & PRD §4.7 | Manual goal & submission verification, checklist, optimistic concurrency (`version`), suspicious indicators, keyboard shortcuts | `/admin/goals/:id`, `/admin/submissions/:id`, `verification_logs` | Integration + concurrency + E2E |
| REQ-12 | Master Phase 12 & PRD §5 | Authoritative completion eligibility, 9 reports, CSV & Web Worker Excel export with formula sanitization, deduplicated notifications & announcements | `/student/result`, `/admin/eligibility`, `/admin/reports`, `/admin/exports`, `src/workers/export.worker.ts` | Unit + Integration + E2E |
| REQ-13 | Master Phase 13 | Private R2 uploads (WebP compression, size/MIME/magic-byte check, pending lifecycle, optional-evidence fallback) | `worker/lib/storage.ts`, `/api/evidence/*` | Unit + Integration |
| REQ-14 | Master Phase 14 | CSP/security headers, identity-based rate limiting, Turnstile bot protection, no client secrets, structured logging | `worker/lib/security.ts`, `public/_headers`, `wrangler.jsonc` | Security tests + bundle check |
| REQ-15 | Master Phase 15 | CI/CD pipeline, backup & restore scripts, monitoring, quota verification | `.github/workflows/*`, `scripts/backup.ts`, `scripts/restore.ts` | Dry-run & restore test |
| REQ-16 | Master Phase 16 | Unit, auth/role, integration, E2E, negative scenarios, k6 load scripts, staging seed, readiness report | `tests/*`, `scripts/seed.ts`, `docs/PRODUCTION_READINESS_REPORT.md` | Full test run |
