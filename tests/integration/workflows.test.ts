// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { midnightInTimezoneToUtc } from "@shared/challenge-time";
import { createSignedTestJwt, createTestHarness, type TestHarness } from "../helpers/test-db";

describe("Full Backend Integration Workflows (Turso + Drizzle + Worker API)", () => {
  let h: TestHarness;
  let adminToken: string;
  let student1Token: string;
  let student2Token: string;

  beforeEach(async () => {
    // Set challenge activity start = 2026-12-01, test baseline = Dec 2 10:00 IST (Day 1 window open)
    const dec2MorningIst =
      midnightInTimezoneToUtc("2026-12-02", "Asia/Kolkata").getTime() + 10 * 3600_000;
    h = await createTestHarness(dec2MorningIst);

    adminToken = await createSignedTestJwt({
      sub: "workos_admin",
      email: "admin@sbce.ac.in",
      name: "Coordinator",
    });
    student1Token = await createSignedTestJwt({
      sub: "workos_s1",
      email: "s1@sbce.ac.in",
      name: "Student One",
    });
    student2Token = await createSignedTestJwt({
      sub: "workos_s2",
      email: "s2@sbce.ac.in",
      name: "Student Two",
    });

    // Provision users via /api/me, then promote admin directly in DB
    const adminMe = (await (await h.api("GET", "/api/me", { token: adminToken })).json()) as {
      user: { id: string };
    };
    await h.client.execute({
      sql: "UPDATE users SET role = 'admin' WHERE id = ?;",
      args: [adminMe.user.id],
    });

    await h.api("GET", "/api/me", { token: student1Token });
    await h.api("GET", "/api/me", { token: student2Token });

    // Configure challenge start date via admin settings
    const settingsRes = await h.api("PATCH", "/api/admin/settings", {
      token: adminToken,
      body: {
        activityStartDate: "2026-12-01",
        durationDays: 30,
        status: "active",
      },
    });
    expect(settingsRes.status).toBe(200);
  });

  afterEach(() => {
    h.client.close();
  });

  async function onboardStudent(token: string, muId: string, linkedinSlug: string) {
    return h.api("POST", "/api/register", {
      token,
      body: {
        fullName: muId,
        department: "Computer Science & Engineering (CSE)",
        division: "A",
        academicYear: "First Year",
        muId,
        linkedinUrl: `https://www.linkedin.com/in/${linkedinSlug}`,
        useOAuthAvatar: true,
        rulesAcknowledged: true,
      },
    });
  }

  it("enforces onboarding, unique µ-ID, goal approval gate, atomic idempotent submissions, BOLA, optimistic review, and private R2 evidence", async () => {
    // 1. Onboard student 1 & 2, verify duplicate µ-ID rejected
    expect((await onboardStudent(student1Token, "s1@mulearn", "s1")).status).toBe(201);
    expect((await onboardStudent(student2Token, "s1@mulearn", "s2")).status).toBe(409);
    expect((await onboardStudent(student2Token, "s2@mulearn", "s2")).status).toBe(201);

    // 2. Student 1 creates personal goal
    const goalRes = await h.api("POST", "/api/goals", {
      token: student1Token,
      body: {
        title: "Build 30 TypeScript utilities",
        category: "Programming",
        description: "Write and test one TypeScript module every single day for 30 days.",
        expectedOutcome: "30 tested TypeScript utilities published in my learning log.",
      },
    });
    expect(goalRes.status).toBe(201);
    const goalData = (await goalRes.json()) as { goal: { id: string; version: number } };

    // 3. Unapproved goal CANNOT submit daily activity (server-enforced!)
    const blockedSub = await h.api("POST", "/api/submissions", {
      token: student1Token,
      headers: { "Idempotency-Key": "idem-blocked-goal-001" },
      body: {
        activityDescription: "Attempted submission before goal approval.",
        linkedinPostUrl: "https://www.linkedin.com/posts/s1_day1",
        declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
        tasks: [{ title: "Task 1", taskUrl: "", description: "" }],
      },
    });
    expect(blockedSub.status).toBe(422);

    // 4. Admin approves goal (test rejection remark requirement + optimistic locking first)
    const badReject = await h.api("PATCH", `/api/admin/goals/${goalData.goal.id}`, {
      token: adminToken,
      body: { decision: "rejected", remarks: "no", version: goalData.goal.version },
    });
    expect(badReject.status).toBe(400);

    const approveGoal = await h.api("PATCH", `/api/admin/goals/${goalData.goal.id}`, {
      token: adminToken,
      body: { decision: "approved", remarks: "Well scoped!", version: goalData.goal.version },
    });
    expect(approveGoal.status).toBe(200);

    // 5. Upload valid PNG evidence to R2 adapter, reject fake HTML disguised as PNG
    const authBad = await h.api("POST", "/api/evidence/authorize", {
      token: student1Token,
      body: {
        purpose: "submission_evidence",
        mimeType: "image/png",
        fileSize: 512,
        originalFilename: "malicious.png",
      },
    });
    expect(authBad.status).toBe(201);
    const badEv = (await authBad.json()) as { evidenceId: string; uploadUrl: string };
    const fakePut = await h.api("PUT", badEv.uploadUrl, {
      token: student1Token,
      headers: { "Content-Type": "image/png" },
      rawBody: new TextEncoder().encode("<html><script>alert(1)</script></html>"),
    });
    expect(fakePut.status).toBe(400);

    const authGood = await h.api("POST", "/api/evidence/authorize", {
      token: student1Token,
      body: {
        purpose: "submission_evidence",
        mimeType: "image/png",
        fileSize: 128,
        originalFilename: "proof.png",
      },
    });
    const goodEv = (await authGood.json()) as { evidenceId: string; uploadUrl: string };
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
    const goodPut = await h.api("PUT", goodEv.uploadUrl, {
      token: student1Token,
      headers: { "Content-Type": "image/png" },
      rawBody: pngBytes,
    });
    expect(goodPut.status).toBe(200);

    // 6. Submit Day 1 with Idempotency-Key -> commits cleanly
    const submissionPayload = {
      activityDescription: "Implemented strict IST date helper and wrote 6 unit tests.",
      learningSummary: "Learned date-fns-tz midnight boundary handling.",
      linkedinPostUrl: "https://www.linkedin.com/posts/s1_day1_ument",
      declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
      tasks: [{ title: "Git Foundations", taskUrl: "https://app.mulearn.org/t/1", description: "" }],
      evidenceFileId: goodEv.evidenceId,
    };

    const subRes1 = await h.api("POST", "/api/submissions", {
      token: student1Token,
      headers: { "Idempotency-Key": "idem-day1-submit-1111" },
      body: submissionPayload,
    });
    expect(subRes1.status).toBe(201);
    const subData1 = (await subRes1.json()) as { submission: { id: string; dayNumber: number; version: number } };
    expect(subData1.submission.dayNumber).toBe(1);

    // 7. Identical retry with same Idempotency-Key returns same committed submission (even after window closes!)
    const afterCloseMs =
      midnightInTimezoneToUtc("2026-12-03", "Asia/Kolkata").getTime() + 60_000;
    const replayRes = await h.api("POST", "/api/submissions", {
      token: student1Token,
      headers: { "Idempotency-Key": "idem-day1-submit-1111" },
      body: submissionPayload,
      nowMs: afterCloseMs,
    });
    expect(replayRes.status).toBe(201);
    const replayData = (await replayRes.json()) as { submission: { id: string } };
    expect(replayData.submission.id).toBe(subData1.submission.id);

    // Reusing same Idempotency-Key with different payload -> 409 Conflict
    const mismatchRes = await h.api("POST", "/api/submissions", {
      token: student1Token,
      headers: { "Idempotency-Key": "idem-day1-submit-1111" },
      body: { ...submissionPayload, activityDescription: "Modified description trying to hijack key" },
    });
    expect(mismatchRes.status).toBe(409);

    // Different Idempotency-Key in same window -> 409 DUPLICATE_SUBMISSION
    const dupRes = await h.api("POST", "/api/submissions", {
      token: student1Token,
      headers: { "Idempotency-Key": "idem-day1-submit-2222" },
      body: submissionPayload,
    });
    expect(dupRes.status).toBe(409);

    // 8. In-window edit preserves revision history
    const editRes = await h.api("PATCH", `/api/submissions/${subData1.submission.id}`, {
      token: student1Token,
      body: {
        ...submissionPayload,
        activityDescription: "Implemented strict IST date helper and wrote 10 unit tests.",
      },
    });
    expect(editRes.status).toBe(200);

    // 9. Cross-student BOLA protection (Student 2 cannot read Student 1's submission or evidence)
    expect(
      (await h.api("GET", `/api/submissions/${subData1.submission.id}`, { token: student2Token }))
        .status
    ).toBe(403);
    expect(
      (await h.api("GET", `/api/evidence/${goodEv.evidenceId}`, { token: student2Token })).status
    ).toBe(403);

    // Owner and Admin CAN read private evidence
    expect(
      (await h.api("GET", `/api/evidence/${goodEv.evidenceId}`, { token: student1Token })).status
    ).toBe(200);
    expect(
      (await h.api("GET", `/api/evidence/${goodEv.evidenceId}`, { token: adminToken })).status
    ).toBe(200);

    // 10. Admin review with optimistic concurrency check (stale version = 1 fails because edit bumped to 2)
    const staleReview = await h.api("PATCH", `/api/admin/submissions/${subData1.submission.id}`, {
      token: adminToken,
      body: {
        decision: "verified",
        remarks: "Looks great",
        checklist: {
          relatesToGoal: true,
          linkedinMatchesActivity: true,
          linkedinBelongsToParticipant: true,
          requiredHashtagsPresent: true,
          mulearnTaskReported: true,
          mulearnTaskVerified: true,
          evidenceRelevant: true,
          appearsGenuine: true,
        },
        version: 1,
      },
    });
    expect(staleReview.status).toBe(409);

    const validReview = await h.api("PATCH", `/api/admin/submissions/${subData1.submission.id}`, {
      token: adminToken,
      body: {
        decision: "verified",
        remarks: "Verified all evidence.",
        checklist: {
          relatesToGoal: true,
          linkedinMatchesActivity: true,
          linkedinBelongsToParticipant: true,
          requiredHashtagsPresent: true,
          mulearnTaskReported: true,
          mulearnTaskVerified: true,
          evidenceRelevant: true,
          appearsGenuine: true,
        },
        version: 2,
      },
    });
    expect(validReview.status).toBe(200);

    // 11. Admin reports & sanitized export
    const reportsRes = await h.api("GET", "/api/admin/reports", { token: adminToken });
    expect(reportsRes.status).toBe(200);
    const exportRes = await h.api("GET", "/api/admin/export?scope=participants", {
      token: adminToken,
    });
    expect(exportRes.status).toBe(200);
  });
});
