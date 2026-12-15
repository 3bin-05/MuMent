# µMENT — Manual Administrator Provisioning & Revocation

**Critical Rule**: µMENT supports strictly two application roles: `user` and `admin`. Every new account registered through Firebase Google Sign-In always receives `role: "user"`. There is NO administrator registration page, NO email allowlist, NO promotion API, NO custom claims role override, and NO role-management UI.

## 1. How a Coordinator Becomes an Administrator
1. The coordinator visits µMENT (`/register` or `/login`) and signs in normally with Google (`GoogleAuthProvider`).
2. µMENT atomically creates a standard document at `users/{firebaseUid}` with `role: "user"` (preserving any existing `role` if the account already exists).
3. An authorized database operator opens **Firebase Console** -> **Build** -> **Firestore Database**.
4. Open the `users` collection and locate the coordinator's document by inspecting **BOTH** the verified `email` field and the immutable document ID (`uid` / Firebase UID).
5. Edit the `role` field on `users/{firebaseUid}` from `"user"` to `"admin"` and save the document.
6. Also verify `accountStatus` is `"active"`.
7. Because µMENT subscribes to the signed-in user's own `users/{uid}` document via Firestore `onSnapshot` and enforces permissions in `firestore.rules`, the coordinator receives administrative portal access (`AdminLayout`, `/admin/*`) immediately on UI sync without requiring a redeployment. Subsequent sign-ins preserve `"admin"`.

## 2. How to Revoke Administrator Privileges
1. Open **Firebase Console** -> **Firestore Database** -> `users` -> `{firebaseUid}`.
2. Confirm the `email` and `uid` belong to the intended coordinator.
3. Change the `role` field from `"admin"` back to `"user"` and save.
4. Immediate effect:
   - `firestore.rules` evaluates `isAdmin()` against `users/$(request.auth.uid)` on every read/write and immediately rejects all subsequent administrative Firestore queries and verification writes (`PERMISSION_DENIED`), even if the person still holds an active Firebase Auth session.
   - `AuthProvider` detects the live `users/{uid}` change, clears cached admin TanStack Query data (`queryClient.removeQueries({ queryKey: ["admin"] })`), and redirects/blocks `/admin/*` UI views.
   - Cloudflare Worker `/api/media/authorize-download` verifies `users/{uid}` live via the caller's ID token and denies cross-user evidence downloads immediately.

## 3. Operational Governance & Limitations
- Direct Firebase Console edits bypass application-level `auditLogs` writes.
- Restrict Firebase project Editor/Owner and Cloud Firestore IAM permissions strictly to designated programme infrastructure leads with Google Workspace / Google Cloud MFA enforced.
- Maintain an external operational change log recording who approved each role change, the exact Firebase `uid`, verified `email`, and UTC timestamp.
- Previously fetched client-side exports or browser memory snapshots on a coordinator's local device cannot be erased remotely after revocation; sensitive admin data is never persisted into `localStorage`.
