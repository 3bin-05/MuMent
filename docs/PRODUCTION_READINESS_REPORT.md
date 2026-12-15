# µMENT — Production Readiness Report (Firebase + Cloudinary Architecture)

## 1. Architecture Summary
µMENT has been migrated on branch `migration/firebase-cloudinary` (branched from `main`) from WorkOS AuthKit + Turso + Cloudflare R2 to:
- **Authentication**: Firebase Authentication (`GoogleAuthProvider`, popup + redirect fallback, single `onAuthStateChanged` listener in `AuthProvider`).
- **Database & Rules**: Cloud Firestore (`firestore.rules` + `firestore.indexes.json`) with deny-by-default rules, strict `"user" | "admin"` role immutability, deterministic document IDs (`{enrollmentId}_day_{NN}`), and `request.time` IST submission window enforcement.
- **Media Storage**: Cloudinary (`uploadType: "authenticated"` for private evidence), signed direct uploads, and 5-minute expiring signed downloads via Cloudflare Worker (`/api/media/*`).
- **Hosting & CDN**: Cloudflare Workers with Static Assets (`wrangler.jsonc`), zero Firestore calls on public pages.

## 2. Automated Verification Results (Observed)
- **`npm run lint` (`eslint .`)**: Passed (0 errors; 2 pre-existing `react-refresh/only-export-components` warnings in `src/components/ui/avatar.tsx` and `src/providers/AuthProvider.tsx`).
- **`npm run typecheck` (`tsc -b`)**: Passed (0 TypeScript errors across frontend, shared domain/validation, Cloudflare Worker, scripts, and tests).
- **`npm test` (`vitest run`)**:
  - `tests/unit/validation.test.ts`: 7 passed
  - `tests/unit/challenge-time.test.ts`: 4 passed
  - `tests/unit/eligibility.test.ts`: 5 passed
  - `tests/unit/public-resilience.test.tsx`: 1 passed
  - `tests/integration/worker-media.test.ts`: 5 passed
  - `tests/security/firestore-rules.test.ts`: 5 skipped during plain `npm test` because `FIRESTORE_EMULATOR_HOST` is not set outside emulator execution.
  - **Total non-emulator tests**: 22 passed, 0 failed.
- **`npm run build` (`vite build`)**: Passed (2,792 modules built cleanly in `dist/`).
- **`npm run check:bundle`**: Passed (53 built assets scanned, 0 secret leaks).

## 3. Observed Local Environment Blockers & Pending Live Verification
1. **Firestore Security Rules Emulator Tests (`npm run test:rules`)**:
   - Authored in `tests/security/firestore-rules.test.ts` using `@firebase/rules-unit-testing`.
   - Local execution returned: `Error: firebase-tools no longer supports Java version before 21. Please install a JDK at version 25 or above to get a compatible runtime.` (Local machine has `C:\Program Files\Microsoft\jdk-17.0.21.21-hotspot`).
   - `.github/workflows/ci.yml` configures Java 21 (`actions/setup-java@v4`) so `npm run test:rules` executes in CI, or locally once JDK 21+ is installed.
2. **Playwright E2E (`npm run test:e2e`) & k6 Load Suite (`tests/load/k6-suite.js`)**:
   - Updated for Firebase Auth routes and Firestore/Cloudinary endpoints, awaiting staging Firebase/Cloudinary credentials and a deployed preview environment.

## 4. Operator Go-Live Configuration Checklist
Before opening student registrations for AUDERE ’26:
1. Create staging and production Firebase projects; enable Google sign-in; authorize Cloudflare domains; deploy rules & indexes (`npx firebase deploy --only firestore:rules,firestore:indexes`).
2. Confirm official challenge start date and run `npm run seed:firestore` (with `CHALLENGE_START_DATE=YYYY-MM-DD`).
3. Configure Cloudinary API Key/Secret (`wrangler secret put CLOUDINARY_API_SECRET`) and verify PDF delivery security setting if PDF evidence is enabled.
4. Configure `.github/workflows/backup.yml` secrets (`FIREBASE_SERVICE_ACCOUNT_JSON`, `BACKUP_ENCRYPTION_KEY`) for hourly encrypted Firestore backups.
5. Have coordinators sign in normally once and manually set `role: "admin"` on their verified `users/{uid}` documents in Firebase Console ([docs/ADMIN_PROVISIONING.md](ADMIN_PROVISIONING.md)).
