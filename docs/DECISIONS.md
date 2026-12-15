# µMENT — Architectural & Programme Decisions

## ADR-001: Cloudflare Workers with Static Assets vs. Cloudflare Pages Functions
- **Decision**: Deploy as a single **Cloudflare Workers with Static Assets** application (`wrangler.jsonc` with `main: "worker/index.ts"`, `assets.directory: "dist"`, `assets.not_found_handling: "single-page-application"`, and `assets.run_worker_first: ["/api/*"]`).
- **Rationale**:
  1. Official Cloudflare guidance recommends Workers with Static Assets for new full-stack applications over Pages Functions.
  2. Static assets (public landing pages, JS bundles, CSS, fonts, branding) are served directly from Cloudflare's edge asset manifest without invoking Worker CPU, keeping the public site resilient even during API load or database outages.
  3. Configuring `run_worker_first: ["/api/*"]` ensures API requests always enter the Worker and fail closed rather than falling back to `index.html`.
  4. Native `R2Bucket` bindings, Cron Triggers (for scheduled cleanup/backups if enabled), and unified `wrangler dev` local emulation work cleanly in one codebase.
- **Note**: Only one deployment implementation is maintained.

## ADR-002: Strictly Two Application Roles (`user` and `admin`)
- **Decision**: Only `user` and `admin` roles exist (`CHECK (role IN ('user', 'admin'))`), overriding the earlier `MuMentPRD,md` Section 13.1 reference to a "Super administrator" tier.
- **Rationale**: Explicit master specification requirement. Every newly registered account receives `role = 'user'` enforced at both API and database default levels. Administrator promotion and revocation happen exclusively via manual Turso database operations (`docs/ADMIN_PROVISIONING.md`), never through application endpoints, email allowlists, or UI controls.

## ADR-003: Next-Day Submission Window Boundary Precision (`Asia/Kolkata`)
- **Decision**: Submission windows open at `00:00:00.000` IST (`>= openAt`) inclusive and close at the following `00:00:00.000` IST (`< closeAt`) exclusive.
- **Rationale**: Clarifies the `µment SBC PRD.pdf` phrasing ("12:00 AM ... 11:59 PM") into an unambiguous, gap-free boundary (`[openAt, closeAt)`), matching the master specification ("Opening timestamp is inclusive. Closing timestamp is exclusive. At exactly Wednesday 00:00 IST, Monday's submission window must close."). All timestamps are persisted in UTC ISO-8601 format and evaluated against `Asia/Kolkata` on the server.

## ADR-004: WorkOS AuthKit + Cached JWKS + First-Time Profile Sync
- **Decision**: Frontend uses `@workos-inc/authkit-react` (Google OAuth via WorkOS AuthKit). Backend Worker verifies Bearer JWTs cryptographically using `jose` (`createRemoteJWKSet`) against WorkOS's JWKS endpoint, then queries Turso by immutable `workos_user_id` (`payload.sub`).
- **Rationale**: Avoids calling WorkOS APIs on every request. On first-time sign-in (when `workos_user_id` does not yet exist in Turso), the Worker fetches the authoritative user profile from WorkOS User Management API (`WORKOS_API_KEY`) or verified JWT claims, verifies `email_verified`, and inserts the user with `role = 'user'`. Subsequent sign-ins never overwrite `role`.

## ADR-005: Strict Consistency & Disqualified Participation Policy (Configurable)
- **Decision**: Missing any closed required submission window breaks consistency and marks `eligibility_status = 'disqualified'` (recording `first_missed_day`). By default, `allow_disqualified_submissions` is configurable per challenge (default `true`: disqualified students may continue logging personal activities for habit tracking without restoring official completion eligibility).
- **Rationale**: Respectful to learners while strictly enforcing AUDERE '26 completion criteria.

## ADR-006: Browser-Side Excel Generation (Web Worker)
- **Decision**: Admin APIs return bounded JSON pages (`/api/admin/export`); large `.xlsx` files are generated inside a browser Web Worker (`src/workers/export.worker.ts`) using `exceljs` with formula-injection sanitization.
- **Rationale**: Protects the 10 ms Cloudflare Workers Free CPU execution limit.

## ADR-007: Development & Local Test Adapter Isolation
- **Decision**: When `WORKOS_CLIENT_ID` / `TURSO_DATABASE_URL` / `R2_BUCKET` credentials are absent in local development or automated test suites, an explicitly isolated local development adapter (local libSQL SQLite file + signed local test tokens + local filesystem/memory R2 mock) can be enabled ONLY when `ENVIRONMENT === 'development'` or `'test'` and `ENABLE_DEV_AUTH_BYPASS === 'true'`. Production (`ENVIRONMENT === 'production'`) strictly rejects any dev bypass and fails closed.
- **Rationale**: Enables full-stack local development, integration tests, and Playwright E2E verification without external credentials while guaranteeing zero mock/bypass risk in production.
