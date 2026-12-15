# µMENT — Firestore Security Rules Architecture

- **Rules Version**: `rules_version = '2'` in `firestore.rules`.
- **Default Posture**: Deny-by-default (`match /{document=**} { allow read, write: if false; }`).
- **Role Authority**: `users/{request.auth.uid}.data.role` (`"user"` | `"admin"`) and `accountStatus == "active"`.
- **Role Immutability**:
  - User creation (`users/{uid}`): requires `request.auth.uid == uid`, `request.resource.data.role == "user"`, `request.resource.data.accountStatus == "active"`, `request.resource.data.onboardingCompleted == false`, and `request.resource.data.email == request.auth.token.email`.
  - User update (`users/{uid}`): **forbids** modifying `role`, `uid`, `email`, or `accountStatus` for **all** clients (including admins). Only `displayName`, `photoURL`, `onboardingCompleted` (false→true), and `updatedAt` are client-updatable.
- **Deadline Enforcement**:
  - On `submissions/{subId}` creation, Rules load `challenges/{challengeId}/days/{dayId}` and `personalGoals/{enrollmentId}` via `get()` and enforce:
    - `goal.data.verificationStatus == "approved"`
    - `request.time >= day.data.submissionOpenAt && request.time < day.data.effectiveCloseAt`
    - `request.resource.data.status == "pending_review"`
    - `request.resource.data.submittedAt == request.time`
    - Create-only deterministic ID (`{enrollmentId}_day_{NN}`) prevents duplicate submissions.
- **Admin Operations**:
  - Admins (`isAdmin()`) may read participant profiles/goals/submissions/evidence, update verification status (`"verified"` | `"rejected"`) with optimistic `version == resource.data.version + 1` while keeping `uid`, `enrollmentId`, `dayNumber`, `activityDate`, and `submittedAt` immutable!
