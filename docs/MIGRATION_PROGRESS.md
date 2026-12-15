# µMENT — Firebase & Cloudinary Migration Progress

Branch: `migration/firebase-cloudinary` (branched from pre-migration baseline commit on `main`)

| Phase | Scope | Status | Verification Summary |
|---|---|---|---|
| Phase 1 | Infrastructure audit & migration planning | Completed | Inspected full codebase; confirmed 0 production Turso/WorkOS/R2 records; created migration docs under `docs/` |
| Phase 2 | Firebase SDK initialization & emulator config | Completed | Added `src/lib/firebase/*`, `firebase.json`, emulator guard preventing accidental prod emulator usage |
| Phase 3 | Replace WorkOS AuthKit with Firebase Authentication | Completed | Implemented `GoogleAuthProvider` popup + redirect fallback, `AuthProvider` single-listener state & error mapping |
| Phase 4 | Firebase identity & strict `user`/`admin` role model | Completed | Atomic `users/{uid}` provisioning defaulting `role: "user"`, manual Console promotion documented in `docs/ADMIN_PROVISIONING.md` |
| Phase 5 | Migrate Turso relational schema to Cloud Firestore | Completed | Implemented Firestore collections, `firestore.indexes.json`, and `src/services/*` layer |
| Phase 6 | Account, database & media migration script | Completed | Verified fresh Firebase launch (0 prod records); added dry-run/idempotent `scripts/migrate-turso-to-firestore.ts` |
| Phase 7 | Firestore Security Rules & authorization | Completed (Rules Authored; Local Emulator Blocked by JDK 17) | Authored deny-by-default `firestore.rules` + `@firebase/rules-unit-testing` suite (`tests/security/firestore-rules.test.ts`); local execution blocked by JDK 17 (requires JDK 21+ / runs on CI Java 21) |
| Phase 8 | Preserve strict submission & consistency engine | Completed | Preserved `Asia/Kolkata` windows, `request.time` rule bounds, deterministic `{enrollmentId}_day_{NN}` IDs, `waitForPendingWrites` + online guard |
| Phase 9 | Migrate R2 media storage to Cloudinary | Completed | Direct signed uploads (`authenticated` for evidence), `/api/media/*` Worker routes, Web Crypto SHA-1 signing & expiring `private_download_url` |
| Phase 10 | Adapt frontend pages & routing | Completed | Migrated all auth, student, and admin portals; removed `/auth/callback` route |
| Phase 11 | Student & administrator workflows | Completed | Onboarding, µ-ID uniqueness lock, goal approval gate, daily submission, admin verification queues, Excel/CSV exports, announcements, audit logs, incidents |
| Phase 12 | Performance & scale readiness | Completed | Zero Firestore calls on public pages, compact progress summaries, pagination, deterministic lookups |
| Phase 13 | Minimal Cloudflare Worker boundary | Completed | Retained CDN + `/api/health` + `/api/media/*` using `jose` Google JWKS JWT verification + caller-token Firestore REST reads |
| Phase 14 | Cleanup of obsolete dependencies | Completed | Removed WorkOS, `@libsql/client`, Drizzle ORM, R2 bindings; updated `wrangler.jsonc`, `public/_headers`, `.env.example`, `.github/workflows/*` |
| Phase 15 | Security & verification testing | Partially Verified Locally | Unit (17/17) and Worker integration (5/5) tests passed; Firestore Rules emulator tests written and awaiting JDK 21+ / CI; live E2E & k6 await staging credentials |
| Phase 16 | Documentation, backups & final verification | Completed | Updated runbooks, backup CLI (`scripts/backup-firestore.ts`), secret scanner (`check:bundle`), and `PRODUCTION_READINESS_REPORT.md` |
