# µMENT — Cloud Firestore Schema Design

## Collections & Document IDs

1. **`users/{uid}`**
   - `uid` (string, == doc ID), `email`, `normalizedEmail`, `displayName`, `photoURL`
   - `role`: `"user" | "admin"` (always `"user"` on creation; immutable from client)
   - `accountStatus`: `"active" | "disabled"`
   - `onboardingCompleted`: boolean
   - `createdAt`, `updatedAt` (Timestamps)

2. **`studentProfiles/{uid}`**
   - `uid`, `fullName`, `email`, `department`, `division`, `academicYear`, `muId`, `normalizedMuId`, `linkedinUrl`, `avatarUrl`, `avatarEvidenceId`
   - `rulesAcknowledged`, `acknowledgedAt`, `policyVersion`
   - `searchTokens`: string[] (lowercased prefixes for bounded indexed admin search)
   - `createdAt`, `updatedAt`

3. **`muIdRegistry/{normalizedMuId}`**
   - `uid`, `muId`, `createdAt`
   - Enforces unique `normalizedMuId` across participants atomically inside the onboarding transaction (`!exists(...)` in Security Rules).

4. **`challenges/{challengeId}`** (primary cohort: `audere-26`)
   - `id`, `slug`, `name`, `description`, `activityStartDate`, `activityEndDate`, `durationDays`, `timezone` (`"Asia/Kolkata"`), `registrationOpenAt`, `registrationCloseAt`, `status`, `requiredHashtags`, `config`, `rulesLockedAt`, `updatedAt`
   - Subcollection **`challenges/{challengeId}/days/{dayId}`** (`day_01`..`day_30`):
     - `dayNumber` (1..30), `activityDate` (`YYYY-MM-DD`), `submissionOpenAt` (Timestamp), `submissionCloseAt` (Timestamp), `effectiveCloseAt` (Timestamp)

5. **`enrollments/{challengeId}_{uid}`** (deterministic ID prevents duplicate enrollment)
   - `id`, `uid`, `challengeId`, `enrollmentStatus`, `enrolledAt`, `eligibilityStatus`, `firstMissedDay`, `disqualificationReason`, `completedAt`

6. **`personalGoals/{enrollmentId}`** (1 active goal doc per enrollment)
   - `id`, `uid`, `challengeId`, `enrollmentId`, `title`, `category`, `description`, `expectedOutcome`
   - `verificationStatus`: `"pending_review" | "approved" | "rejected"`
   - `reviewerUid`, `reviewerRemarks`, `approvedAt`, `version`, `revisions` (bounded array <= 15 entries), `createdAt`, `updatedAt`

7. **`submissions/{enrollmentId}_day_{NN}`** (deterministic 2-digit day ID prevents duplicate daily submissions)
   - `id`, `uid`, `challengeId`, `enrollmentId`, `dayId`, `dayNumber`, `activityDate`
   - `submissionOpensAt` (Timestamp copied from authoritative day schedule or verified via `get()` in Rules)
   - `submissionClosesAt` (Timestamp)
   - `activityDescription`, `learningSummary`, `linkedinPostUrl`, `hashtags` (string[]), `muLearnTasks` (bounded array 1..10), `evidenceIds` (string[] max 1), `additionalEvidenceUrl`
   - `status`: `"pending_review" | "verified" | "rejected"`
   - `reviewerUid`, `reviewerRemarks`, `rejectionReason`, `reviewChecklist`, `submittedAt`, `updatedAt`, `reviewedAt`, `version`
   - `revisions` (bounded snapshot array of permitted edits)

8. **`progress/{enrollmentId}`**
   - Derived summary (`uid`, `challengeId`, `enrollmentId`, `submittedDays`, `verifiedDays`, `rejectedDays`, `missedDays`, `currentStreak`, `longestStreak`, `totalMuLearnTasks`, `eligibility`, `firstMissedDay`, `calendarStatus`, `updatedAt`).
   - Protected by Security Rules: students cannot fabricate `verifiedDays`, `eligibility`, or `missedDays`; updated alongside submissions/reviews or recomputed authoritatively from bounded submission reads (`limit(30)`).

9. **`notifications/{uid}/items/{notificationId}`**
   - Deterministic `dedupKey` IDs (`reg_complete`, `reminder_day_01`, etc.) prevent duplicate alerts.
   - `type`, `title`, `message`, `resourceType`, `resourceId`, `isRead`, `readAt`, `createdAt`.

10. **`evidence/{evidenceId}`**
    - `id`, `ownerUid`, `enrollmentId`, `submissionId`, `purpose` (`"profile_avatar" | "submission_evidence"`), `cloudinaryAssetId`, `publicId`, `resourceType`, `deliveryType` (`"authenticated"` or `"upload"`), `format`, `bytes`, `originalFilename`, `status` (`"pending" | "validated" | "attached" | "deleted"`), `createdAt`.

11. **`verificationLogs/{reviewId}`**, **`auditLogs/{logId}`**, **`announcements/{announcementId}`**, **`challengeIncidents/{incidentId}`**.
