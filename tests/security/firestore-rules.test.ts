import fs from "node:fs";
import path from "node:path";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const EMULATOR_AVAILABLE = Boolean(process.env.FIRESTORE_EMULATOR_HOST);

function parseEmulatorHost(raw: string | undefined): { host: string; port: number } {
  const cleaned = (raw || "127.0.0.1:8080").replace(/^https?:\/\//, "");
  const [host, portStr] = cleaned.split(":");
  return {
    host: host || "127.0.0.1",
    port: Number(portStr || 8080),
  };
}

describe.runIf(EMULATOR_AVAILABLE)("Firestore Security Rules enforcement", () => {
  let testEnv: RulesTestEnvironment;

  beforeAll(async () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
    const { host, port } = parseEmulatorHost(process.env.FIRESTORE_EMULATOR_HOST);
    testEnv = await initializeTestEnvironment({
      projectId: "ument-rules-test",
      firestore: {
        host,
        port,
        rules,
      },
    });
  });

  beforeEach(async () => {
    await testEnv.clearFirestore();
  });

  afterAll(async () => {
    await testEnv.cleanup();
  });

  async function seedBaseUsersAndChallenge(options?: {
    goalApproved?: boolean;
    windowState?: "open" | "before_open" | "closed";
    adminDemoted?: boolean;
  }) {
    const nowMs = Date.now();
    let openMs = nowMs - 60_000;
    let closeMs = nowMs + 600_000;
    if (options?.windowState === "before_open") {
      openMs = nowMs + 60_000;
      closeMs = nowMs + 600_000;
    } else if (options?.windowState === "closed") {
      openMs = nowMs - 600_000;
      closeMs = nowMs - 1_000;
    }

    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users", "student-1"), {
        uid: "student-1",
        email: "s1@sbce.edu.in",
        normalizedEmail: "s1@sbce.edu.in",
        displayName: "Student One",
        photoURL: null,
        role: "user",
        accountStatus: "active",
        onboardingCompleted: true,
        createdAt: Timestamp.fromMillis(nowMs - 10_000),
        updatedAt: Timestamp.fromMillis(nowMs - 10_000),
      });

      await setDoc(doc(db, "users", "student-2"), {
        uid: "student-2",
        email: "s2@sbce.edu.in",
        normalizedEmail: "s2@sbce.edu.in",
        displayName: "Student Two",
        photoURL: null,
        role: "user",
        accountStatus: "active",
        onboardingCompleted: true,
        createdAt: Timestamp.fromMillis(nowMs - 10_000),
        updatedAt: Timestamp.fromMillis(nowMs - 10_000),
      });

      await setDoc(doc(db, "users", "coord-1"), {
        uid: "coord-1",
        email: "coord@sbce.edu.in",
        normalizedEmail: "coord@sbce.edu.in",
        displayName: "Coordinator",
        photoURL: null,
        role: options?.adminDemoted ? "user" : "admin",
        accountStatus: "active",
        onboardingCompleted: false,
        createdAt: Timestamp.fromMillis(nowMs - 10_000),
        updatedAt: Timestamp.fromMillis(nowMs - 10_000),
      });

      await setDoc(doc(db, "challenges", "audere-26"), {
        id: "audere-26",
        status: "active",
      });

      await setDoc(doc(db, "challenges", "audere-26", "days", "day_01"), {
        id: "day_01",
        dayNumber: 1,
        activityDate: "2026-04-01",
        submissionOpenAt: Timestamp.fromMillis(openMs),
        submissionCloseAt: Timestamp.fromMillis(closeMs),
        effectiveCloseAt: Timestamp.fromMillis(closeMs),
      });

      await setDoc(doc(db, "enrollments", "audere-26_student-1"), {
        id: "audere-26_student-1",
        uid: "student-1",
        challengeId: "audere-26",
        enrollmentStatus: "active",
        eligibilityStatus: "maintaining_consistency",
      });

      await setDoc(doc(db, "personalGoals", "audere-26_student-1"), {
        id: "audere-26_student-1",
        uid: "student-1",
        challengeId: "audere-26",
        enrollmentId: "audere-26_student-1",
        verificationStatus: options?.goalApproved === false ? "pending_review" : "approved",
        version: 1,
      });
    });
  }

  it("denies unauthenticated reads and writes on protected user/student/admin collections", async () => {
    await seedBaseUsersAndChallenge();
    const anonDb = testEnv.unauthenticatedContext().firestore();

    await assertFails(getDoc(doc(anonDb, "users", "student-1")));
    await assertFails(getDoc(doc(anonDb, "studentProfiles", "student-1")));
    await assertFails(getDoc(doc(anonDb, "auditLogs", "log-1")));
    await assertSucceeds(getDoc(doc(anonDb, "challenges", "audere-26")));
  });

  it("forces role='user' on self-registration and rejects role escalation on create or update", async () => {
    const newStudentDb = testEnv
      .authenticatedContext("new-uid", { email: "new@sbce.edu.in" })
      .firestore();

    // Attempt self-assignment as admin on create -> FAIL
    await assertFails(
      setDoc(doc(newStudentDb, "users", "new-uid"), {
        uid: "new-uid",
        email: "new@sbce.edu.in",
        normalizedEmail: "new@sbce.edu.in",
        displayName: "Attacker",
        photoURL: null,
        role: "admin",
        accountStatus: "active",
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Valid default registration -> SUCCEED
    await assertSucceeds(
      setDoc(doc(newStudentDb, "users", "new-uid"), {
        uid: "new-uid",
        email: "new@sbce.edu.in",
        normalizedEmail: "new@sbce.edu.in",
        displayName: "Legit Student",
        photoURL: null,
        role: "user",
        accountStatus: "active",
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Attempt client-side promotion on own document -> FAIL
    await assertFails(
      updateDoc(doc(newStudentDb, "users", "new-uid"), {
        role: "admin",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("blocks cross-student BOLA access and blocks students from writing progress or audit logs", async () => {
    await seedBaseUsersAndChallenge();
    const s1Db = testEnv.authenticatedContext("student-1", { email: "s1@sbce.edu.in" }).firestore();

    await assertFails(getDoc(doc(s1Db, "users", "student-2")));
    await assertFails(getDoc(doc(s1Db, "submissions", "audere-26_student-2_day_01")));
    await assertFails(
      setDoc(doc(s1Db, "progress", "audere-26_student-1"), {
        uid: "student-1",
        verifiedDays: 30,
        eligibility: "eligible",
      })
    );
    await assertFails(
      setDoc(doc(s1Db, "auditLogs", "fake-log"), {
        actorUid: "student-1",
      })
    );
  });

  it("enforces approved personal goal, open IST window, deterministic submission ID, and non-verified status", async () => {
    // Goal unapproved -> FAIL
    await seedBaseUsersAndChallenge({ goalApproved: false, windowState: "open" });
    const s1Db = testEnv.authenticatedContext("student-1", { email: "s1@sbce.edu.in" }).firestore();

    const validPayload = {
      uid: "student-1",
      challengeId: "audere-26",
      enrollmentId: "audere-26_student-1",
      dayId: "day_01",
      dayNumber: 1,
      activityDate: "2026-04-01",
      activityDescription: "Built accessible modal dialog.",
      linkedinPostUrl: "https://www.linkedin.com/posts/s1_day1",
      declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
      muLearnTasks: [{ title: "UI Component Task", url: "https://app.mulearn.org/task/1" }],
      evidenceIds: [],
      status: "pending_review",
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      version: 1,
    };

    await assertFails(setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), validPayload));

    // Before window open -> FAIL
    await testEnv.clearFirestore();
    await seedBaseUsersAndChallenge({ goalApproved: true, windowState: "before_open" });
    await assertFails(setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), validPayload));

    // After window closed -> FAIL
    await testEnv.clearFirestore();
    await seedBaseUsersAndChallenge({ goalApproved: true, windowState: "closed" });
    await assertFails(setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), validPayload));

    // Inside open window with approved goal -> non-deterministic ID fails, verified status fails, valid SUCCEEDS
    await testEnv.clearFirestore();
    await seedBaseUsersAndChallenge({ goalApproved: true, windowState: "open" });
    await assertFails(setDoc(doc(s1Db, "submissions", "arbitrary-doc-id"), validPayload));
    await assertFails(
      setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), {
        ...validPayload,
        status: "verified",
      })
    );
    await assertSucceeds(setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), validPayload));
  });

  it("allows active admin reviews and immediately blocks revoked admin access", async () => {
    await seedBaseUsersAndChallenge({ goalApproved: true, windowState: "open" });
    const s1Db = testEnv.authenticatedContext("student-1", { email: "s1@sbce.edu.in" }).firestore();
    const adminDb = testEnv.authenticatedContext("coord-1", { email: "coord@sbce.edu.in" }).firestore();

    await assertSucceeds(
      setDoc(doc(s1Db, "submissions", "audere-26_student-1_day_01"), {
        uid: "student-1",
        challengeId: "audere-26",
        enrollmentId: "audere-26_student-1",
        dayId: "day_01",
        dayNumber: 1,
        activityDate: "2026-04-01",
        activityDescription: "Built accessible modal dialog.",
        linkedinPostUrl: "https://www.linkedin.com/posts/s1_day1",
        declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
        muLearnTasks: [{ title: "UI Task" }],
        evidenceIds: [],
        status: "pending_review",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        version: 1,
      })
    );

    // Admin verifies submission -> SUCCEED
    await assertSucceeds(
      updateDoc(doc(adminDb, "submissions", "audere-26_student-1_day_01"), {
        status: "verified",
        reviewerUid: "coord-1",
        version: 2,
      })
    );

    // Demote admin in database directly -> FAIL subsequent admin write
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "users", "coord-1"), { role: "user" });
    });

    await assertFails(
      updateDoc(doc(adminDb, "submissions", "audere-26_student-1_day_01"), {
        status: "rejected",
        reviewerUid: "coord-1",
        version: 3,
      })
    );
  });
});
