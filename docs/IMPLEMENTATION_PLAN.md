# µMENT — Implementation Plan

## Pre-Implementation Checklist
- [x] Inspect project directory (`µment SBC PRD.pdf`, `MuMentPRD,md`)
- [x] Read both PRDs and reconcile conflicts with Master Specification
- [x] Identify branding assets (no image files present; create custom µMENT SVG wordmark + document configurable institutional logos)
- [x] Establish production architecture (Cloudflare Workers + Static Assets, React/Vite/TS, WorkOS AuthKit, Turso + Drizzle, R2, Turnstile)
- [x] Design Turso ER schema (17 relational tables with strict constraints)
- [x] Define complete public, student, admin, and API routes
- [x] Document external dependencies and requirement traceability
- [x] Establish multi-layer testing strategy (Vitest, RTL, Playwright, k6)

## 16-Phase Sequential Execution Plan
1. **Phase 1**: Project initialization & engineering foundation (Vite, TS strict, ESLint, Prettier, Tailwind, shadcn/ui primitives, Drizzle, Vitest, Playwright, Wrangler, CI).
2. **Phase 2**: Design system & visual identity (white/purple tokens, Manrope + Inter typography, accessible reusable UI components, responsive 360px+ layouts).
3. **Phase 3**: Public website & authentication entry points (12+ public routes, static-first, resilient to DB/Auth downtime, no fabricated dates).
4. **Phase 4**: WorkOS authentication & Turso-controlled roles (`user` | `admin` only, JWKS verification, immutable `workos_user_id` mapping, role preservation, manual DB provisioning docs).
5. **Phase 5**: Turso database architecture (Drizzle schema, SQL migrations, constraints, indexes, foreign keys, bounded queries).
6. **Phase 6**: Student onboarding & personal profiles (4-step onboarding, R2 avatar upload, private profile with full history timeline, allowlisted edits).
7. **Phase 7**: Challenge configuration & personal goal verification (7-stage lifecycle, IST schedule generator, goal setup, admin approval/rejection, server-enforced goal gate).
8. **Phase 8**: Daily submission engine & strict consistency (`Asia/Kolkata` next-day windows, Day 30 -> Day 31, atomic transactions, idempotency keys, revision history, broken-streak UX, draft recovery).
9. **Phase 9**: Student dashboard & consistency calendar (consolidated dashboard API, 30-day interactive calendar, live countdown, TanStack Query caching).
10. **Phase 10**: Administrator dashboard & participant monitoring (overview metrics, Recharts visualizations, debounced/paginated directory, individual 30-day inspection, consistency buckets).
11. **Phase 11**: Administrative verification & authenticity review (goal & submission review queues, unified verification panel, checklist, optimistic concurrency control `version`, suspicious indicators, keyboard shortcuts).
12. **Phase 12**: Completion eligibility, reports & notifications (authoritative eligibility calculation, student result page, admin eligibility categories, 9 reports, CSV + Web Worker Excel export with formula sanitization, deduplicated notifications & announcements).
13. **Phase 13**: Cloudflare R2 file storage (browser image compression to WebP, pending-upload lifecycle, size/MIME/magic-byte validation, private authorized retrieval, graceful fallback).
14. **Phase 14**: Security, concurrency & production performance (CSP & security headers, identity-based rate limiting, Turnstile verification, bundle splitting, graceful degradation, outage incident logging).
15. **Phase 15**: Cloudflare deployment, monitoring & disaster recovery (`wrangler.jsonc`, GitHub Actions CI/CD, Turso/R2 backup & restore scripts, structured logging, quota verification).
16. **Phase 16**: Comprehensive testing & production readiness (unit, auth/role, integration, E2E student/admin journeys, negative scenarios, k6 load scripts, staging seed, `PRODUCTION_READINESS_REPORT.md`).
