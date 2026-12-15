# µMENT — Data Migration & Cutover Guide

## Current Status
- No real production student accounts, goals, submissions, or R2 evidence files exist in the pre-migration WorkOS/Turso/R2 deployment.
- Fresh Firebase initialization is appropriate for initial launch.

## Controlled Migration Script (`scripts/migrate-turso-to-firestore.ts`)
If staging or future Turso exports must be transferred to Firestore:
1. Supports `--dry-run` (validates source records and reports planned writes without mutating Firestore).
2. Uses deterministic document IDs (`users/{uid}`, `enrollments/{challengeId}_{uid}`, `personalGoals/{enrollmentId}`, `submissions/{enrollmentId}_day_{NN}`) for idempotent re-runs.
3. Never auto-promotes imported accounts to `admin` — all imported users receive `role: "user"`, and coordinators are manually promoted in Firebase Console after verifying their new Firebase UID and email.
4. Preserves original `activityDate`, `submittedAt`, `verificationStatus`, `reviewerRemarks`, and historical streaks.
