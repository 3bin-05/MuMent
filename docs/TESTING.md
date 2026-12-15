# µMENT — Testing Strategy

## Test Pyramid
1. **Unit Tests (`tests/unit/` via Vitest)**:
   - IST timezone conversion & `[openAt, closeAt)` next-day submission window boundaries (including midnight transitions and Day 30 -> Day 31).
   - Streak calculation (current, longest), missed-day detection, and strict completion eligibility.
   - Hashtag normalization, LinkedIn URL strict hostname validation, Zod schemas, CSV/Excel formula-injection neutralization, idempotency hashing, and role validation.
2. **Component Tests (`tests/unit/` / `tests/components/` via React Testing Library + Vitest)**:
   - Public pages offline/DB-outage resilience, form validation, broken-streak banner, 30-day calendar accessibility.
3. **Authentication, Role & Security Tests (`tests/security/` via Vitest)**:
   - All 15 mandatory role/auth enforcement tests: default `user` role, registration payload injection rejection, profile edit privilege escalation rejection, manual DB promotion & demotion, role preservation across sign-ins, cross-student BOLA prevention, optimistic concurrency conflicts, rate limiting, and secret-free frontend bundle inspection.
4. **Integration Tests (`tests/integration/` via Vitest + real libSQL/Turso test DB)**:
   - End-to-end API handler execution against real SQLite/libSQL (`@libsql/client`): onboarding, goal approval gate, atomic submission + unique constraint, idempotency replay & conflict, revision history, admin verification + optimistic locking, notifications deduplication, R2 pending-upload lifecycle, reports & exports.
5. **End-to-End Tests (`tests/e2e/` via Playwright)**:
   - Complete student journey, complete admin journey (with manual DB promotion & demotion), responsive mobile (`360px` & `390px`) and desktop (`1280px`) checks, negative flows, zero console errors.
6. **Load & Stress Tests (`tests/load/` via Grafana k6)**:
   - Public traffic (1,000 VUs), normal/peak student traffic (100 / 500 VUs), mixed 1,000 VUs, 500-submission 10s burst, duplicate idempotency storm, evidence burst, admin concurrent review, 1,500-user stress test, 1-hour endurance script.
