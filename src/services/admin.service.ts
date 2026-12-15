import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from "firebase/firestore";
import { findActiveSubmissionDay, generateChallengeSchedule } from "@shared/challenge-time";
import { evaluateParticipantConsistency } from "@shared/eligibility";
import { sanitizeSpreadsheetCell } from "@shared/validation/sanitize";
import {
  adminAnnouncementSchema,
  adminGoalDecisionSchema,
  adminIncidentSchema,
  adminSettingsUpdateSchema,
  adminSubmissionDecisionSchema,
  hasAllRequiredHashtags,
} from "@shared/validation/schemas";
import {
  fetchChallengeAndSchedule,
  PRIMARY_CHALLENGE_ID,
} from "@/services/challenge.service";
import { mapPersonalGoalDoc, type PersonalGoalDoc } from "@/services/goal.service";
import { mapSubmissionDoc, type DailySubmissionDoc } from "@/services/submission.service";
import type { ChallengeSummary, GoalVerificationStatus } from "@shared/types/domain";

export interface AdminParticipantRow {
  userId: string;
  fullName: string | null;
  email: string;
  avatarUrl: string | null;
  department: string | null;
  division: string | null;
  academicYear: string | null;
  muId: string | null;
  linkedinUrl: string | null;
  contactNumber: string | null;
  enrollmentId: string;
  goalId: string | null;
  goalTitle: string | null;
  goalCategory: string | null;
  goalStatus: GoalVerificationStatus | null;
  submittedDays: number;
  verifiedDays: number;
  pendingReviewDays: number;
  rejectedDays: number;
  missedDays: number;
  currentStreak: number;
  longestStreak: number;
  totalMulearnTasks: number;
  eligibilityStatus: string;
  eligibilityReason: string;
  firstMissedDay: number | null;
  lastSubmittedAt: string | null;
  submittedTodayOpenWindow: boolean;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

async function writeAuditEntry(
  db: Firestore,
  actorUid: string,
  actorEmail: string,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  const id = crypto.randomUUID();
  await setDoc(doc(db, "auditLogs", id), {
    id,
    actorUid,
    actorEmail,
    action,
    resourceType,
    resourceId,
    metadata: metadata ?? null,
    createdAt: serverTimestamp(),
  });
}

async function fetchBoundedSubmissions(
  db: Firestore,
  maxTotal = 15000
): Promise<DailySubmissionDoc[]> {
  const results: DailySubmissionDoc[] = [];
  let cursor: QueryDocumentSnapshot<DocumentData> | undefined;
  const pageSize = 5000;

  while (results.length < maxTotal) {
    const batchLimit = Math.min(pageSize, maxTotal - results.length);
    const q = cursor
      ? query(collection(db, "submissions"), startAfter(cursor), limit(batchLimit))
      : query(collection(db, "submissions"), limit(batchLimit));
    const snap = await getDocs(q);
    for (const d of snap.docs) {
      results.push(mapSubmissionDoc(d.id, d.data() as Record<string, unknown>));
    }
    if (snap.docs.length < batchLimit) break;
    cursor = snap.docs[snap.docs.length - 1];
  }

  return results;
}

/**
 * Loads bounded participant aggregates for admin monitoring, consistency, eligibility, and reports.
 */
export async function fetchAdminParticipantAggregates(
  db: Firestore,
  maxParticipants = 600
): Promise<{
  challenge: ChallengeSummary;
  activeWindow: ReturnType<typeof findActiveSubmissionDay>;
  schedule: Awaited<ReturnType<typeof fetchChallengeAndSchedule>>["schedule"];
  aggregates: AdminParticipantRow[];
  allSubmissions: DailySubmissionDoc[];
}> {
  const nowMs = Date.now();
  const [{ challenge, schedule }, profilesSnap, goalsSnap, allSubmissions] = await Promise.all([
    fetchChallengeAndSchedule(db),
    getDocs(
      query(
        collection(db, "studentProfiles"),
        orderBy("createdAt", "desc"),
        limit(maxParticipants)
      )
    ),
    getDocs(query(collection(db, "personalGoals"), limit(maxParticipants))),
    fetchBoundedSubmissions(db, 15000),
  ]);

  const activeWindow = findActiveSubmissionDay(schedule, nowMs);
  const goalByEnrollment = new Map<string, PersonalGoalDoc>();
  for (const gDoc of goalsSnap.docs) {
    const g = mapPersonalGoalDoc(gDoc.id, gDoc.data() as Record<string, unknown>);
    goalByEnrollment.set(g.enrollmentId, g);
  }

  const subsByEnrollment = new Map<string, DailySubmissionDoc[]>();
  for (const sub of allSubmissions) {
    const arr = subsByEnrollment.get(sub.enrollmentId) ?? [];
    arr.push(sub);
    subsByEnrollment.set(sub.enrollmentId, arr);
  }

  const aggregates: AdminParticipantRow[] = profilesSnap.docs.map((pDoc) => {
    const p = pDoc.data() as Record<string, unknown>;
    const uid = pDoc.id;
    const enrollmentId = `${challenge.id}_${uid}`;
    const goal = goalByEnrollment.get(enrollmentId) ?? null;
    const eSubs = subsByEnrollment.get(enrollmentId) ?? [];

    const consistency = evaluateParticipantConsistency({
      schedule,
      submissions: eSubs.map((s) => ({
        challengeDayId: s.dayId,
        dayNumber: s.dayNumber,
        verificationStatus: s.status,
        taskCount: s.muLearnTasks.length,
      })),
      goalStatus: goal?.verificationStatus ?? null,
      nowMs,
      timeZone: challenge.timezone,
    });

    const lastSub = eSubs.reduce<string | null>(
      (acc, cur) => (!acc || cur.submittedAt > acc ? cur.submittedAt : acc),
      null
    );

    const submittedTodayOpenWindow = activeWindow
      ? eSubs.some((s) => s.dayId === activeWindow.id)
      : false;

    return {
      userId: uid,
      fullName: typeof p["fullName"] === "string" ? p["fullName"] : null,
      email: String(p["email"] ?? ""),
      avatarUrl: typeof p["avatarUrl"] === "string" ? p["avatarUrl"] : null,
      department: typeof p["department"] === "string" ? p["department"] : null,
      division: typeof p["division"] === "string" ? p["division"] : null,
      academicYear: typeof p["academicYear"] === "string" ? p["academicYear"] : null,
      muId: typeof p["muId"] === "string" ? p["muId"] : null,
      linkedinUrl: typeof p["linkedinUrl"] === "string" ? p["linkedinUrl"] : null,
      contactNumber: typeof p["contactNumber"] === "string" ? p["contactNumber"] : null,
      enrollmentId,
      goalId: goal?.id ?? null,
      goalTitle: goal?.title ?? null,
      goalCategory: goal?.category ?? null,
      goalStatus: goal?.verificationStatus ?? null,
      submittedDays: consistency.submittedDays,
      verifiedDays: consistency.verifiedDays,
      pendingReviewDays: consistency.pendingReviewDays,
      rejectedDays: consistency.rejectedDays,
      missedDays: consistency.missedDays,
      currentStreak: consistency.currentStreak,
      longestStreak: consistency.longestStreak,
      totalMulearnTasks: consistency.totalMulearnTasks,
      eligibilityStatus: consistency.eligibilityStatus,
      eligibilityReason: consistency.eligibilityReason,
      firstMissedDay: consistency.firstMissedDay,
      lastSubmittedAt: lastSub,
      submittedTodayOpenWindow,
    };
  });

  return { challenge, activeWindow, schedule, aggregates, allSubmissions };
}

export async function fetchAdminOverview(db: Firestore) {
  const [usersCountSnap, aggData] = await Promise.all([
    getCountFromServer(collection(db, "users")),
    fetchAdminParticipantAggregates(db),
  ]);

  const { challenge, activeWindow, schedule, aggregates, allSubmissions } = aggData;

  const dayTrendsMap = new Map<
    number,
    { dayNumber: number; submitted: number; verified: number; pending: number; rejected: number }
  >();
  for (const d of schedule) {
    dayTrendsMap.set(d.dayNumber, {
      dayNumber: d.dayNumber,
      submitted: 0,
      verified: 0,
      pending: 0,
      rejected: 0,
    });
  }
  for (const s of allSubmissions) {
    const entry = dayTrendsMap.get(s.dayNumber) ?? {
      dayNumber: s.dayNumber,
      submitted: 0,
      verified: 0,
      pending: 0,
      rejected: 0,
    };
    entry.submitted += 1;
    if (s.status === "verified") entry.verified += 1;
    else if (s.status === "pending_review") entry.pending += 1;
    else entry.rejected += 1;
    dayTrendsMap.set(s.dayNumber, entry);
  }

  const deptCounts = new Map<
    string,
    { department: string; participants: number; eligibleOrConsistent: number }
  >();
  for (const p of aggregates) {
    const dept = p.department || "Unassigned";
    const row = deptCounts.get(dept) ?? {
      department: dept,
      participants: 0,
      eligibleOrConsistent: 0,
    };
    row.participants += 1;
    if (p.eligibilityStatus === "maintaining_consistency" || p.eligibilityStatus === "eligible") {
      row.eligibleOrConsistent += 1;
    }
    deptCounts.set(dept, row);
  }

  const totalMulearnTasks = allSubmissions.reduce((acc, s) => acc + s.muLearnTasks.length, 0);

  return {
    challenge,
    activeWindow,
    summary: {
      totalRegisteredUsers: usersCountSnap.data().count,
      completedOnboarding: aggregates.length,
      goalsAwaitingApproval: aggregates.filter((a) => a.goalStatus === "pending_review").length,
      approvedGoals: aggregates.filter((a) => a.goalStatus === "approved").length,
      activeParticipants: aggregates.filter((a) => a.goalStatus === "approved").length,
      maintainingConsistency: aggregates.filter(
        (a) => a.eligibilityStatus === "maintaining_consistency"
      ).length,
      disqualifiedParticipants: aggregates.filter((a) => a.eligibilityStatus === "disqualified")
        .length,
      completedEligible: aggregates.filter((a) => a.eligibilityStatus === "eligible").length,
      awaitingFinalVerification: aggregates.filter(
        (a) => a.eligibilityStatus === "pending_final_verification"
      ).length,
      openWindowSubmissions: activeWindow
        ? aggregates.filter((a) => a.submittedTodayOpenWindow).length
        : 0,
      totalDailySubmissions: allSubmissions.length,
      verifiedSubmissions: allSubmissions.filter((s) => s.status === "verified").length,
      pendingReviewSubmissions: allSubmissions.filter((s) => s.status === "pending_review").length,
      rejectedSubmissions: allSubmissions.filter((s) => s.status === "rejected").length,
      totalMulearnTasks,
    },
    dailyTrend: Array.from(dayTrendsMap.values()),
    departmentBreakdown: Array.from(deptCounts.values()),
  };
}

export async function fetchAdminParticipantDetail(db: Firestore, uid: string) {
  const [{ challenge, schedule }, userSnap, profileSnap] = await Promise.all([
    fetchChallengeAndSchedule(db),
    getDoc(doc(db, "users", uid)),
    getDoc(doc(db, "studentProfiles", uid)),
  ]);

  if (!userSnap.exists()) {
    throw new Error("Participant not found.");
  }

  const u = userSnap.data() as Record<string, unknown>;
  const p = profileSnap.exists() ? (profileSnap.data() as Record<string, unknown>) : null;
  const enrollmentId = `${challenge.id}_${uid}`;

  const [goalSnap, subsSnap] = await Promise.all([
    getDoc(doc(db, "personalGoals", enrollmentId)),
    getDocs(
      query(
        collection(db, "submissions"),
        where("enrollmentId", "==", enrollmentId),
        limit(35)
      )
    ),
  ]);

  const goal = goalSnap.exists()
    ? mapPersonalGoalDoc(goalSnap.id, goalSnap.data() as Record<string, unknown>)
    : null;
  const submissions = subsSnap.docs
    .map((s) => mapSubmissionDoc(s.id, s.data() as Record<string, unknown>))
    .sort((a, b) => a.dayNumber - b.dayNumber);

  const consistency = evaluateParticipantConsistency({
    schedule,
    submissions: submissions.map((s) => ({
      challengeDayId: s.dayId,
      dayNumber: s.dayNumber,
      verificationStatus: s.status,
      taskCount: s.muLearnTasks.length,
    })),
    goalStatus: goal?.verificationStatus ?? null,
    nowMs: Date.now(),
    timeZone: challenge.timezone,
  });

  return {
    participant: {
      id: uid,
      fullName: typeof u["displayName"] === "string" ? u["displayName"] : null,
      email: String(u["email"] ?? ""),
      firebaseUid: uid,
      avatarUrl: typeof u["photoURL"] === "string" ? u["photoURL"] : null,
      accountStatus: String(u["accountStatus"] ?? "active"),
    },
    profile: p
      ? {
          department: String(p["department"] ?? ""),
          division: String(p["division"] ?? ""),
          muId: String(p["muId"] ?? ""),
          linkedinUrl: String(p["linkedinUrl"] ?? ""),
          contactNumber: String(p["contactNumber"] ?? ""),
        }
      : null,
    goal,
    consistency,
    submissions,
  };
}

export async function fetchAdminGoalsQueue(db: Firestore, statusFilter: string) {
  const q =
    statusFilter === "all"
      ? query(collection(db, "personalGoals"), orderBy("updatedAt", "asc"), limit(100))
      : query(
          collection(db, "personalGoals"),
          where("verificationStatus", "==", statusFilter),
          limit(100)
        );

  const goalsSnap = await getDocs(q);
  const profilesSnap = await getDocs(query(collection(db, "studentProfiles"), limit(600)));
  const profileByUid = new Map<string, Record<string, unknown>>();
  for (const d of profilesSnap.docs) {
    profileByUid.set(d.id, d.data() as Record<string, unknown>);
  }

  return goalsSnap.docs
    .map((gDoc) => {
      const goal = mapPersonalGoalDoc(gDoc.id, gDoc.data() as Record<string, unknown>);
      const p = profileByUid.get(goal.uid);
      return {
        goal,
        student: {
          id: goal.uid,
          fullName: typeof p?.["fullName"] === "string" ? p["fullName"] : null,
          email: String(p?.["email"] ?? ""),
          department: typeof p?.["department"] === "string" ? p["department"] : null,
          division: typeof p?.["division"] === "string" ? p["division"] : null,
          muId: typeof p?.["muId"] === "string" ? p["muId"] : null,
          linkedinUrl: typeof p?.["linkedinUrl"] === "string" ? p["linkedinUrl"] : null,
        },
      };
    })
    .sort((a, b) => Date.parse(a.goal.updatedAt) - Date.parse(b.goal.updatedAt));
}

export async function fetchAdminGoalDetail(db: Firestore, goalId: string) {
  const goalSnap = await getDoc(doc(db, "personalGoals", goalId));
  if (!goalSnap.exists()) throw new Error("Personal goal not found.");
  const goal = mapPersonalGoalDoc(goalSnap.id, goalSnap.data() as Record<string, unknown>);
  const profileSnap = await getDoc(doc(db, "studentProfiles", goal.uid));
  const p = profileSnap.exists() ? (profileSnap.data() as Record<string, unknown>) : null;

  return {
    goal,
    student: {
      id: goal.uid,
      fullName: typeof p?.["fullName"] === "string" ? p["fullName"] : null,
      email: String(p?.["email"] ?? ""),
      department: typeof p?.["department"] === "string" ? p["department"] : null,
      division: typeof p?.["division"] === "string" ? p["division"] : null,
      muId: typeof p?.["muId"] === "string" ? p["muId"] : null,
      linkedinUrl: typeof p?.["linkedinUrl"] === "string" ? p["linkedinUrl"] : null,
    },
  };
}

export async function reviewAdminGoal(params: {
  db: Firestore;
  adminUid: string;
  adminEmail: string;
  goalId: string;
  input: unknown;
}): Promise<void> {
  const parsed = adminGoalDecisionSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid goal decision.");
  }

  const input = parsed.data;
  const goalRef = doc(params.db, "personalGoals", params.goalId);
  let targetUid = "";
  let goalTitle = "";
  let nextVersion = input.version + 1;

  await runTransaction(params.db, async (tx) => {
    const snap = await tx.get(goalRef);
    if (!snap.exists()) throw new Error("Personal goal not found.");
    const current = mapPersonalGoalDoc(snap.id, snap.data() as Record<string, unknown>);
    if (current.version !== input.version) {
      throw new Error(
        "CONCURRENT_REVIEW: This personal goal was updated concurrently. Refresh and try again."
      );
    }

    targetUid = current.uid;
    goalTitle = current.title;
    nextVersion = current.version + 1;

    tx.update(goalRef, {
      verificationStatus: input.decision,
      reviewerUid: params.adminUid,
      reviewerRemarks: input.remarks || null,
      approvedAt: input.decision === "approved" ? serverTimestamp() : null,
      version: nextVersion,
      updatedAt: serverTimestamp(),
    });

    const logId = crypto.randomUUID();
    tx.set(doc(params.db, "verificationLogs", logId), {
      id: logId,
      targetType: "goal",
      targetId: current.id,
      studentUid: current.uid,
      enrollmentId: current.enrollmentId,
      reviewerUid: params.adminUid,
      decision: input.decision,
      remarks: input.remarks || null,
      createdAt: serverTimestamp(),
    });
  });

  await Promise.all([
    writeAuditEntry(
      params.db,
      params.adminUid,
      params.adminEmail,
      `goal_${input.decision}`,
      "personalGoal",
      params.goalId,
      { studentUid: targetUid, remarks: input.remarks }
    ),
    setDoc(
      doc(
        params.db,
        "notifications",
        targetUid,
        "items",
        `goal_decision_${params.goalId}_v${nextVersion}`
      ),
      {
        type: input.decision === "approved" ? "goal_approved" : "goal_rejected",
        title:
          input.decision === "approved"
            ? "Personal goal approved"
            : "Personal goal requires revision",
        message:
          input.decision === "approved"
            ? `Your personal goal "${goalTitle}" has been approved. Daily submissions unlock during active windows.`
            : `Your personal goal "${goalTitle}" was rejected: ${input.remarks}`,
        resourceType: "goal",
        resourceId: params.goalId,
        isRead: false,
        readAt: null,
        createdAt: serverTimestamp(),
      }
    ),
  ]);
}

export async function fetchAdminSubmissionsQueue(
  db: Firestore,
  filters: { status: string; dayNumber?: number; search?: string }
) {
  const constraints = [];
  if (filters.status !== "all") {
    constraints.push(where("status", "==", filters.status));
  }
  if (filters.dayNumber) {
    constraints.push(where("dayNumber", "==", filters.dayNumber));
  }

  const snap = await getDocs(
    constraints.length > 0
      ? query(collection(db, "submissions"), ...constraints, limit(250))
      : query(collection(db, "submissions"), orderBy("submittedAt", "asc"), limit(150))
  );
  const profilesSnap = await getDocs(query(collection(db, "studentProfiles"), limit(600)));
  const profileByUid = new Map<string, Record<string, unknown>>();
  for (const d of profilesSnap.docs) {
    profileByUid.set(d.id, d.data() as Record<string, unknown>);
  }

  const docs = snap.docs
    .map((d) => mapSubmissionDoc(d.id, d.data() as Record<string, unknown>))
    .sort((a, b) => Date.parse(a.submittedAt) - Date.parse(b.submittedAt))
    .slice(0, 150);
  const urlCounts = new Map<string, number>();
  for (const s of docs) {
    const key = s.linkedinPostUrl.trim().toLowerCase();
    urlCounts.set(key, (urlCounts.get(key) ?? 0) + 1);
  }

  const search = (filters.search || "").trim().toLowerCase();

  return docs
    .map((s) => {
      const p = profileByUid.get(s.uid);
      return {
        submission: s,
        student: {
          id: s.uid,
          fullName: typeof p?.["fullName"] === "string" ? p["fullName"] : null,
          email: String(p?.["email"] ?? ""),
          department: typeof p?.["department"] === "string" ? p["department"] : null,
          division: typeof p?.["division"] === "string" ? p["division"] : null,
          muId: typeof p?.["muId"] === "string" ? p["muId"] : null,
        },
        flags: {
          duplicateLinkedinUrl: (urlCounts.get(s.linkedinPostUrl.trim().toLowerCase()) ?? 1) > 1,
        },
      };
    })
    .filter((row) => {
      if (!search) return true;
      const hay = `${row.student.fullName ?? ""} ${row.student.email} ${row.student.muId ?? ""}`.toLowerCase();
      return hay.includes(search);
    });
}

export async function fetchAdminSubmissionDetail(db: Firestore, submissionId: string) {
  const subSnap = await getDoc(doc(db, "submissions", submissionId));
  if (!subSnap.exists()) throw new Error("Submission not found.");
  const submission = mapSubmissionDoc(subSnap.id, subSnap.data() as Record<string, unknown>);

  const [{ challenge }, profileSnap, goalSnap, sameUrlSnap, nextPendingSnap, evSnaps] =
    await Promise.all([
      fetchChallengeAndSchedule(db),
      getDoc(doc(db, "studentProfiles", submission.uid)),
      getDoc(doc(db, "personalGoals", submission.enrollmentId)),
      getDocs(
        query(
          collection(db, "submissions"),
          where("linkedinPostUrl", "==", submission.linkedinPostUrl),
          limit(10)
        )
      ),
      getDocs(
        query(
          collection(db, "submissions"),
          where("status", "==", "pending_review"),
          limit(10)
        )
      ),
      Promise.all(submission.evidenceIds.map((eid) => getDoc(doc(db, "evidence", eid)))),
    ]);

  const p = profileSnap.exists() ? (profileSnap.data() as Record<string, unknown>) : null;
  const goal = goalSnap.exists()
    ? mapPersonalGoalDoc(goalSnap.id, goalSnap.data() as Record<string, unknown>)
    : null;

  const sameUrlDocs = sameUrlSnap.docs.map((d) =>
    mapSubmissionDoc(d.id, d.data() as Record<string, unknown>)
  );

  const evidence = evSnaps
    .filter((e) => e.exists())
    .map((e) => {
      const raw = e.data() as Record<string, unknown>;
      return {
        id: e.id,
        originalFilename: String(raw["originalFilename"] ?? "evidence"),
        format: String(raw["format"] ?? ""),
        bytes: Number(raw["bytes"] ?? 0),
        deliveryType: String(raw["deliveryType"] ?? "authenticated"),
      };
    });

  const nextPendingSubmissionId =
    nextPendingSnap.docs.find((d) => d.id !== submission.id)?.id ?? null;

  return {
    challenge,
    submission,
    student: {
      id: submission.uid,
      fullName: typeof p?.["fullName"] === "string" ? p["fullName"] : null,
      email: String(p?.["email"] ?? ""),
      department: typeof p?.["department"] === "string" ? p["department"] : null,
      division: typeof p?.["division"] === "string" ? p["division"] : null,
      muId: typeof p?.["muId"] === "string" ? p["muId"] : null,
      linkedinUrl: typeof p?.["linkedinUrl"] === "string" ? p["linkedinUrl"] : null,
    },
    goal,
    evidence,
    suspiciousIndicators: {
      reusedLinkedinUrlSameParticipant: sameUrlDocs.some(
        (s) => s.id !== submission.id && s.enrollmentId === submission.enrollmentId
      ),
      sharedLinkedinUrlAcrossParticipants: sameUrlDocs.some(
        (s) => s.id !== submission.id && s.enrollmentId !== submission.enrollmentId
      ),
      missingRequiredHashtags: !hasAllRequiredHashtags(
        submission.declaredHashtags,
        challenge.requiredHashtags
      ),
    },
    nextPendingSubmissionId,
  };
}

export async function reviewAdminSubmission(params: {
  db: Firestore;
  adminUid: string;
  adminEmail: string;
  submissionId: string;
  input: unknown;
}): Promise<void> {
  const parsed = adminSubmissionDecisionSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid submission verification decision.");
  }

  const input = parsed.data;
  const subRef = doc(params.db, "submissions", params.submissionId);
  let studentUid = "";
  let dayNumber = 0;
  let nextVersion = input.version + 1;

  await runTransaction(params.db, async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists()) throw new Error("Submission not found.");
    const current = mapSubmissionDoc(snap.id, snap.data() as Record<string, unknown>);
    if (current.version !== input.version) {
      throw new Error(
        "CONCURRENT_REVIEW: This submission was reviewed or edited concurrently. Refresh and try again."
      );
    }

    studentUid = current.uid;
    dayNumber = current.dayNumber;
    nextVersion = current.version + 1;

    tx.update(subRef, {
      status: input.decision,
      reviewerUid: params.adminUid,
      reviewerRemarks: input.remarks || null,
      rejectionReason: input.decision === "rejected" ? input.rejectionReason || input.remarks : null,
      reviewChecklist: input.checklist,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      version: nextVersion,
    });

    const logId = crypto.randomUUID();
    tx.set(doc(params.db, "verificationLogs", logId), {
      id: logId,
      targetType: "submission",
      targetId: current.id,
      studentUid: current.uid,
      enrollmentId: current.enrollmentId,
      reviewerUid: params.adminUid,
      decision: input.decision,
      remarks: input.remarks || null,
      checklist: input.checklist,
      createdAt: serverTimestamp(),
    });
  });

  await Promise.all([
    writeAuditEntry(
      params.db,
      params.adminUid,
      params.adminEmail,
      `submission_${input.decision}`,
      "submission",
      params.submissionId,
      { dayNumber, studentUid, remarks: input.remarks }
    ),
    setDoc(
      doc(
        params.db,
        "notifications",
        studentUid,
        "items",
        `sub_decision_${params.submissionId}_v${nextVersion}`
      ),
      {
        type: input.decision === "verified" ? "submission_verified" : "submission_rejected",
        title:
          input.decision === "verified"
            ? `Day ${dayNumber} submission verified`
            : `Day ${dayNumber} submission rejected`,
        message:
          input.decision === "verified"
            ? `Your Day ${dayNumber} activity and µLearn task have been verified by µLearn SBC.`
            : `Your Day ${dayNumber} submission was rejected: ${input.remarks}`,
        resourceType: "submission",
        resourceId: params.submissionId,
        isRead: false,
        readAt: null,
        createdAt: serverTimestamp(),
      }
    ),
  ]);
}

export async function generateExportDataset(
  db: Firestore,
  adminUid: string,
  adminEmail: string,
  scope: "participants" | "submissions"
): Promise<Array<Record<string, string | number>>> {
  const { aggregates, allSubmissions, schedule } = await fetchAdminParticipantAggregates(db);
  const byUid = new Map(aggregates.map((a) => [a.userId, a]));
  const dayDateMap = new Map(schedule.map((d) => [d.id, d.activityDate]));

  let rows: Array<Record<string, string | number>>;
  if (scope === "submissions") {
    rows = allSubmissions.map((s) => {
      const p = byUid.get(s.uid);
      return {
        studentName: sanitizeSpreadsheetCell(p?.fullName ?? ""),
        email: sanitizeSpreadsheetCell(p?.email ?? ""),
        department: sanitizeSpreadsheetCell(p?.department ?? ""),
        division: sanitizeSpreadsheetCell(p?.division ?? ""),
        muId: sanitizeSpreadsheetCell(p?.muId ?? ""),
        contactNumber: sanitizeSpreadsheetCell(p?.contactNumber ?? ""),
        linkedinProfile: sanitizeSpreadsheetCell(p?.linkedinUrl ?? ""),
        personalGoal: sanitizeSpreadsheetCell(p?.goalTitle ?? ""),
        dayNumber: s.dayNumber,
        activityDate: dayDateMap.get(s.dayId) ?? s.activityDate,
        activityDescription: sanitizeSpreadsheetCell(s.activityDescription),
        linkedinPostUrl: sanitizeSpreadsheetCell(s.linkedinPostUrl),
        declaredHashtags: sanitizeSpreadsheetCell(s.declaredHashtags.join(" ")),
        mulearnTasks: sanitizeSpreadsheetCell(s.muLearnTasks.map((t) => t.title).join(" | ")),
        mulearnTaskLinks: sanitizeSpreadsheetCell(
          s.muLearnTasks.map((t) => t.taskUrl || "").filter(Boolean).join(" | ")
        ),
        verificationStatus: s.status,
        rejectionReason: sanitizeSpreadsheetCell(s.rejectionReason ?? s.reviewerRemarks ?? ""),
        submittedAt: s.submittedAt,
      };
    });
  } else {
    rows = aggregates.map((p) => ({
      studentName: sanitizeSpreadsheetCell(p.fullName ?? ""),
      email: sanitizeSpreadsheetCell(p.email),
      department: sanitizeSpreadsheetCell(p.department ?? ""),
      division: sanitizeSpreadsheetCell(p.division ?? ""),
      muId: sanitizeSpreadsheetCell(p.muId ?? ""),
      contactNumber: sanitizeSpreadsheetCell(p.contactNumber ?? ""),
      linkedinProfile: sanitizeSpreadsheetCell(p.linkedinUrl ?? ""),
      personalGoal: sanitizeSpreadsheetCell(p.goalTitle ?? ""),
      goalStatus: p.goalStatus ?? "not_submitted",
      submittedDays: p.submittedDays,
      verifiedDays: p.verifiedDays,
      pendingReviewDays: p.pendingReviewDays,
      rejectedDays: p.rejectedDays,
      missedDays: p.missedDays,
      currentStreak: p.currentStreak,
      longestStreak: p.longestStreak,
      totalMulearnTasks: p.totalMulearnTasks,
      finalEligibility: p.eligibilityStatus,
      eligibilityReason: sanitizeSpreadsheetCell(p.eligibilityReason),
    }));
  }

  await writeAuditEntry(db, adminUid, adminEmail, "admin_export_generated", "export", scope, {
    rowCount: rows.length,
  });

  return rows;
}

export async function publishAdminAnnouncement(params: {
  db: Firestore;
  adminUid: string;
  adminEmail: string;
  input: unknown;
}): Promise<void> {
  const parsed = adminAnnouncementSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid announcement.");
  }

  const input = parsed.data;
  const id = crypto.randomUUID();

  await setDoc(doc(params.db, "announcements", id), {
    id,
    challengeId: PRIMARY_CHALLENGE_ID,
    authorUid: params.adminUid,
    title: input.title,
    body: input.body,
    priority: input.priority,
    isPublished: input.publish,
    publishedAt: input.publish ? serverTimestamp() : null,
    createdAt: serverTimestamp(),
  });

  await writeAuditEntry(
    params.db,
    params.adminUid,
    params.adminEmail,
    "announcement_created",
    "announcement",
    id,
    { title: input.title, priority: input.priority }
  );
}

export async function fetchAdminAuditLogs(db: Firestore, maxRows = 60) {
  const snap = await getDocs(
    query(collection(db, "auditLogs"), orderBy("createdAt", "desc"), limit(maxRows))
  );
  return snap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      action: String(raw["action"] ?? ""),
      resourceType: String(raw["resourceType"] ?? ""),
      resourceId: String(raw["resourceId"] ?? ""),
      actorEmail: typeof raw["actorEmail"] === "string" ? raw["actorEmail"] : null,
      createdAt: toIso(raw["createdAt"]),
    };
  });
}

export async function fetchAdminIncidents(db: Firestore) {
  const snap = await getDocs(
    query(collection(db, "challengeIncidents"), orderBy("createdAt", "desc"), limit(30))
  );
  return snap.docs.map((d) => {
    const raw = d.data() as Record<string, unknown>;
    return {
      id: d.id,
      title: String(raw["title"] ?? ""),
      description: String(raw["description"] ?? ""),
      status: String(raw["status"] ?? "recorded"),
      createdAt: toIso(raw["createdAt"]),
    };
  });
}

export async function updateAdminChallengeSettings(params: {
  db: Firestore;
  adminUid: string;
  adminEmail: string;
  input: unknown;
}): Promise<void> {
  const parsed = adminSettingsUpdateSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid challenge settings.");
  }

  const input = parsed.data;
  const { challenge } = await fetchChallengeAndSchedule(params.db);
  const rulesLocked = Boolean(
    challenge.rulesLockedAt ||
      ["active", "verification", "completed", "archived"].includes(challenge.status)
  );

  if (
    rulesLocked &&
    (input.activityStartDate !== undefined || input.durationDays !== undefined)
  ) {
    throw new Error(
      "Activity start date and challenge duration are locked once the challenge is active."
    );
  }

  const nextStart =
    input.activityStartDate !== undefined ? input.activityStartDate : challenge.activityStartDate;
  const nextDuration = input.durationDays ?? challenge.durationDays;
  const nextStatus = input.status ?? challenge.status;
  const shouldLock =
    !challenge.rulesLockedAt && ["active", "verification", "completed"].includes(nextStatus);
  const nextConfig = input.config ? { ...challenge.config, ...input.config } : challenge.config;

  let nextEndDate = challenge.activityEndDate;
  const batch = writeBatch(params.db);

  if (nextStart) {
    const generated = generateChallengeSchedule(nextStart, nextDuration, challenge.timezone);
    nextEndDate = generated[generated.length - 1]?.activityDate ?? null;

    for (const day of generated) {
      const dayId = `day_${String(day.dayNumber).padStart(2, "0")}`;
      batch.set(
        doc(params.db, "challenges", challenge.id, "days", dayId),
        {
          id: dayId,
          dayNumber: day.dayNumber,
          activityDate: day.activityDate,
          submissionOpenAt: Timestamp.fromDate(new Date(day.submissionOpenAt)),
          submissionCloseAt: Timestamp.fromDate(new Date(day.submissionCloseAt)),
          effectiveCloseAt: Timestamp.fromDate(new Date(day.submissionCloseAt)),
        },
        { merge: true }
      );
    }
  }

  batch.set(
    doc(params.db, "challenges", challenge.id),
    {
      id: challenge.id,
      slug: challenge.slug,
      name: input.name ?? challenge.name,
      description: input.description ?? challenge.description,
      activityStartDate: nextStart,
      activityEndDate: nextEndDate,
      durationDays: nextDuration,
      timezone: challenge.timezone,
      status: nextStatus,
      requiredHashtags: input.requiredHashtags ?? challenge.requiredHashtags,
      config: nextConfig,
      rulesLockedAt: shouldLock ? serverTimestamp() : challenge.rulesLockedAt,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );

  await batch.commit();

  await writeAuditEntry(
    params.db,
    params.adminUid,
    params.adminEmail,
    "challenge_settings_updated",
    "challenge",
    challenge.id,
    { status: nextStatus, activityStartDate: nextStart, durationDays: nextDuration }
  );
}

export async function recordAdminIncident(params: {
  db: Firestore;
  adminUid: string;
  adminEmail: string;
  input: unknown;
}): Promise<void> {
  const parsed = adminIncidentSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid incident details.");
  }

  const input = parsed.data;
  const id = crypto.randomUUID();
  await setDoc(doc(params.db, "challengeIncidents", id), {
    id,
    challengeId: PRIMARY_CHALLENGE_ID,
    challengeDayId: input.challengeDayId ?? null,
    title: input.title,
    description: input.description,
    incidentStartAt: input.incidentStartAt,
    incidentEndAt: input.incidentEndAt,
    extendedCloseAt: input.extendedCloseAt ?? null,
    status: input.extendedCloseAt ? "approved_extension" : "recorded",
    approvedBy: params.adminUid,
    createdAt: serverTimestamp(),
  });

  await writeAuditEntry(
    params.db,
    params.adminUid,
    params.adminEmail,
    "challenge_incident_recorded",
    "challengeIncident",
    id,
    { title: input.title }
  );
}
