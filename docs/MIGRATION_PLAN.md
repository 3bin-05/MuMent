# µMENT — Migration Plan (WorkOS + Turso + R2 → Firebase + Cloudinary)

## 1. Existing Data Status Assessment
- **Production Data**: **None.** No real student accounts, personal goals, submissions, verification logs, or R2 evidence files exist in any live production database or bucket. Only synthetic local/staging test fixtures and scripts exist.
- **Implication**: No live WorkOS-to-Firebase user migration or R2-to-Cloudinary file transfer is required prior to launch. However, idempotent migration scripts with `--dry-run` (`scripts/migrate-turso-to-firestore.ts`) are provided per Phase 6 so any staging/existing exports can be transferred safely if ever needed.

## 2. Complete Repository Migration Inventory

| Module / Area | Classification | Rationale / Action |
|---|---|---|
| `src/components/ui/*`, `src/styles/globals.css`, `src/components/shared/*` | **Retain** | White/purple design system, accessibility, countdowns, badges, dialogs, error boundaries unchanged |
| `src/pages/public/*`, `src/layouts/PublicLayout.tsx` | **Retain / Refactor minor** | Static public website unchanged; `usePublicChallenge` & `StatusPage` updated for Firestore / Worker health |
| `shared/challenge-time.ts`, `shared/eligibility.ts`, `shared/constants/programme.ts`, `shared/validation/*` | **Retain** | Authoritative IST schedule, strict consistency, eligibility, LinkedIn/hashtag validation, formula sanitization unchanged |
| `src/workers/export.worker.ts` | **Retain** | Browser Web Worker ExcelJS generator unchanged |
| `src/services/draftStorage.ts`, `src/services/imageOptimization.ts` | **Retain** | Local user-scoped drafts & browser WebP compression unchanged |
| `src/providers/AuthProvider.tsx`, `src/pages/authentication/AuthEntryPage.tsx` | **Replace** | Replace WorkOS AuthKit + `/api/dev-token` with Firebase `GoogleAuthProvider` + `onAuthStateChanged` + Firestore `users/{uid}` listener |
| `src/hooks/useStudentDashboard.ts`, `src/pages/student/*` | **Refactor** | Migrate data fetching & mutations from `/api/*` SQL endpoints to Firestore services + signed Cloudinary media |
| `src/pages/admin/*` | **Refactor** | Migrate admin overview, participant search/pagination, goal/submission review transactions, consistency, eligibility, reports, exports, announcements, audit logs, settings to Firestore |
| `src/lib/firebase/*`, `src/services/*.service.ts` | **Create** | Centralized singleton Firebase init (`config.ts`, `app.ts`, `auth.ts`, `firestore.ts`, `emulator.ts`) and typed Firestore/Cloudinary services |
| `firestore.rules`, `firestore.indexes.json`, `firebase.json` | **Create** | Deny-by-default Firestore Security Rules, composite indexes, and emulator configuration |
| `worker/index.ts`, `worker/lib/*`, `worker/routes/*` | **Replace / Simplify** | Remove Turso/libSQL/Drizzle/WorkOS/R2 routes; retain minimal Worker only for Firebase ID token verification + Cloudinary upload signing, upload confirmation, expiring `authorize-download`, deletion, and `/api/health` |
| `@workos-inc/authkit-react`, `@libsql/client`, `drizzle-orm`, `drizzle-kit` | **Remove after migration** | Remove cleanly in Phase 14 once Firebase + Cloudinary pass all tests |
| `drizzle/*`, `scripts/migrate.ts`, `scripts/restore.ts`, `scripts/backup.ts` | **Replace / Archive** | Replace runtime SQL dependency with Firestore backup/export scripts; keep legacy SQL schema archived on `main` branch |

## 3. Sequential 16-Phase Execution
1. **Phase 1**: Audit, Git branch (`migration/firebase-cloudinary`), migration docs.
2. **Phase 2**: Firebase SDK singleton initialization + Emulator Suite wiring.
3. **Phase 3**: Replace WorkOS AuthKit with Firebase Authentication (`GoogleAuthProvider`).
4. **Phase 4**: `users/{uid}` identity model, strictly `user` | `admin`, manual Firebase Console promotion/revocation.
5. **Phase 5**: Firestore document schema (`users`, `studentProfiles`, `challenges`, `days`, `enrollments`, `personalGoals`, `submissions`, `progress`, `notifications`, `evidence`, `verificationLogs`, `auditLogs`, `announcements`, `challengeIncidents`, `muIdRegistry`).
6. **Phase 6**: Data migration & dry-run tooling + cutover documentation.
7. **Phase 7**: Production `firestore.rules`, `firestore.indexes.json`, and `@firebase/rules-unit-testing` suite.
8. **Phase 8**: Submission engine (`request.time` IST window rules, deterministic IDs, offline write safety, strict consistency).
9. **Phase 9**: Cloudinary signed uploads, private `authenticated` delivery, expiring download authorization, optional-evidence fallback.
10. **Phase 10**: Migrate Student & Admin portals to Firestore services & transactions.
11. **Phase 11**: Optimize listeners (`onSnapshot` only on own user/goal/progress/bounded notifications) & Firestore read budget.
12. **Phase 12**: Auth burst capacity, shared Wi-Fi safeguards, Spark/Blaze contingency.
13. **Phase 13**: Minimal Cloudflare Worker (`/api/media/*`, `/api/health`) + CSP headers.
14. **Phase 14**: Remove WorkOS, Turso, Drizzle, R2 runtime dependencies & clean up repo.
15. **Phase 15**: Unit, Security Rules Emulator, Auth, E2E, and k6 load testing.
16. **Phase 16**: Final backups, monitoring, `PRODUCTION_READINESS_REPORT.md`, and beginner-friendly credential guide.
