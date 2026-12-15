import {
  doc,
  getDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { personalGoalSchema } from "@shared/validation/schemas";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import type { GoalVerificationStatus } from "@shared/types/domain";

export interface GoalRevisionRecord {
  version: number;
  title: string;
  category: string;
  description: string;
  expectedOutcome: string;
  verificationStatus: string;
  createdAt: string;
}

export interface PersonalGoalDoc {
  id: string;
  uid: string;
  challengeId: string;
  enrollmentId: string;
  title: string;
  category: string;
  description: string;
  expectedOutcome: string;
  verificationStatus: GoalVerificationStatus;
  reviewerUid: string | null;
  reviewerRemarks: string | null;
  approvedAt: string | null;
  version: number;
  revisions: GoalRevisionRecord[];
  createdAt: string;
  updatedAt: string;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export function mapPersonalGoalDoc(id: string, d: Record<string, unknown>): PersonalGoalDoc {
  const rawRevisions = Array.isArray(d["revisions"]) ? d["revisions"] : [];
  return {
    id,
    uid: String(d["uid"] ?? ""),
    challengeId: String(d["challengeId"] ?? PRIMARY_CHALLENGE_ID),
    enrollmentId: String(d["enrollmentId"] ?? id),
    title: String(d["title"] ?? ""),
    category: String(d["category"] ?? ""),
    description: String(d["description"] ?? ""),
    expectedOutcome: String(d["expectedOutcome"] ?? ""),
    verificationStatus: (d["verificationStatus"] as GoalVerificationStatus) ?? "pending_review",
    reviewerUid: typeof d["reviewerUid"] === "string" ? d["reviewerUid"] : null,
    reviewerRemarks: typeof d["reviewerRemarks"] === "string" ? d["reviewerRemarks"] : null,
    approvedAt: d["approvedAt"] ? toIso(d["approvedAt"]) : null,
    version: Number(d["version"] ?? 1),
    revisions: rawRevisions.map((r) => {
      const item = r as Record<string, unknown>;
      return {
        version: Number(item["version"] ?? 1),
        title: String(item["title"] ?? ""),
        category: String(item["category"] ?? ""),
        description: String(item["description"] ?? ""),
        expectedOutcome: String(item["expectedOutcome"] ?? ""),
        verificationStatus: String(item["verificationStatus"] ?? "pending_review"),
        createdAt: toIso(item["createdAt"]),
      };
    }),
    createdAt: toIso(d["createdAt"]),
    updatedAt: toIso(d["updatedAt"]),
  };
}

export async function fetchPersonalGoal(
  db: Firestore,
  enrollmentId: string
): Promise<PersonalGoalDoc | null> {
  const snap = await getDoc(doc(db, "personalGoals", enrollmentId));
  if (!snap.exists()) return null;
  return mapPersonalGoalDoc(snap.id, snap.data() as Record<string, unknown>);
}

export function subscribePersonalGoal(
  db: Firestore,
  enrollmentId: string,
  onGoal: (goal: PersonalGoalDoc | null) => void
): Unsubscribe {
  return onSnapshot(doc(db, "personalGoals", enrollmentId), (snap) => {
    if (!snap.exists()) {
      onGoal(null);
      return;
    }
    onGoal(mapPersonalGoalDoc(snap.id, snap.data() as Record<string, unknown>));
  });
}

export async function createPersonalGoal(params: {
  db: Firestore;
  uid: string;
  enrollmentId: string;
  input: unknown;
}): Promise<PersonalGoalDoc> {
  const parsed = personalGoalSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid personal goal.");
  }

  const input = parsed.data;
  const goalRef = doc(params.db, "personalGoals", params.enrollmentId);
  const nowIso = new Date().toISOString();
  const rev: GoalRevisionRecord = {
    version: 1,
    title: input.title,
    category: input.category,
    description: input.description,
    expectedOutcome: input.expectedOutcome,
    verificationStatus: "pending_review",
    createdAt: nowIso,
  };

  await runTransaction(params.db, async (tx) => {
    const existing = await tx.get(goalRef);
    if (existing.exists()) {
      throw new Error("A personal goal already exists for this enrollment. Edit it instead.");
    }

    tx.set(goalRef, {
      id: params.enrollmentId,
      uid: params.uid,
      challengeId: PRIMARY_CHALLENGE_ID,
      enrollmentId: params.enrollmentId,
      title: input.title,
      category: input.category,
      description: input.description,
      expectedOutcome: input.expectedOutcome,
      verificationStatus: "pending_review",
      reviewerUid: null,
      reviewerRemarks: null,
      approvedAt: null,
      version: 1,
      revisions: [rev],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  await setDoc(
    doc(params.db, "notifications", params.uid, "items", `goal_submitted_${params.enrollmentId}_v1`),
    {
      type: "goal_submitted",
      title: "Personal goal submitted for review",
      message: `Your goal "${input.title}" is pending verification by µLearn SBC.`,
      resourceType: "goal",
      resourceId: params.enrollmentId,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    }
  );

  const created = await fetchPersonalGoal(params.db, params.enrollmentId);
  return created!;
}

export async function revisePersonalGoal(params: {
  db: Firestore;
  uid: string;
  enrollmentId: string;
  input: unknown;
}): Promise<PersonalGoalDoc> {
  const parsed = personalGoalSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid personal goal update.");
  }

  const input = parsed.data;
  const goalRef = doc(params.db, "personalGoals", params.enrollmentId);
  let nextVersion = 2;

  await runTransaction(params.db, async (tx) => {
    const snap = await tx.get(goalRef);
    if (!snap.exists()) {
      throw new Error("Personal goal not found.");
    }
    const existing = mapPersonalGoalDoc(snap.id, snap.data() as Record<string, unknown>);
    if (existing.verificationStatus === "approved") {
      throw new Error("Approved personal goals are locked against modification.");
    }

    nextVersion = existing.version + 1;
    const newRev: GoalRevisionRecord = {
      version: nextVersion,
      title: input.title,
      category: input.category,
      description: input.description,
      expectedOutcome: input.expectedOutcome,
      verificationStatus: "pending_review",
      createdAt: new Date().toISOString(),
    };

    tx.update(goalRef, {
      title: input.title,
      category: input.category,
      description: input.description,
      expectedOutcome: input.expectedOutcome,
      verificationStatus: "pending_review",
      reviewerUid: null,
      reviewerRemarks: null,
      approvedAt: null,
      version: nextVersion,
      revisions: [newRev, ...existing.revisions].slice(0, 15),
      updatedAt: serverTimestamp(),
    });
  });

  await setDoc(
    doc(
      params.db,
      "notifications",
      params.uid,
      "items",
      `goal_submitted_${params.enrollmentId}_v${nextVersion}`
    ),
    {
      type: "goal_submitted",
      title: "Personal goal updated for review",
      message: `Your revised goal "${input.title}" (v${nextVersion}) is awaiting µLearn SBC review.`,
      resourceType: "goal",
      resourceId: params.enrollmentId,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    }
  );

  const updated = await fetchPersonalGoal(params.db, params.enrollmentId);
  return updated!;
}
