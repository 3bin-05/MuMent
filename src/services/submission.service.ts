import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  waitForPendingWrites,
  where,
  type Firestore,
} from "firebase/firestore";
import { dailySubmissionSchema, hasAllRequiredHashtags } from "@shared/validation/schemas";
import { findActiveSubmissionDay, isWindowOpen } from "@shared/challenge-time";
import { evaluateParticipantConsistency } from "@shared/eligibility";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import type { StudentDisplaySnapshot } from "@/services/progress.service";
import type {
  AttachmentSummary,
  ChallengeDaySchedule,
  ChallengeSummary,
  ReviewChecklist,
  SubmissionVerificationStatus,
} from "@shared/types/domain";

export interface SubmissionTaskRecord {
  id: string;
  title: string;
  taskHashtag?: string | null;
  taskUrl: string | null;
  description: string | null;
}

export interface SubmissionRevisionRecord {
  version: number;
  activityDescription: string;
  learningSummary: string | null;
  linkedinPostUrl: string;
  declaredHashtags: string[];
  tasks: SubmissionTaskRecord[];
  editedAt: string;
}

export interface DailySubmissionDoc {
  id: string;
  uid: string;
  challengeId: string;
  enrollmentId: string;
  assignedMentorId?: string | null;
  taskHashtag?: string | null;
  taskCatalogVersion?: string | null;
  reviewedByRole?: string | null;
  dayId: string;
  dayNumber: number;
  activityDate: string;
  activityDescription: string;
  learningSummary: string | null;
  linkedinPostUrl: string;
  declaredHashtags: string[];
  muLearnTasks: SubmissionTaskRecord[];
  evidenceIds: string[];
  /** Compact embedded attachment metadata (zero extra evidence doc reads). Never stores signed URLs. */
  attachments: AttachmentSummary[];
  additionalEvidenceUrl: string | null;
  status: SubmissionVerificationStatus;
  reviewerUid: string | null;
  reviewerRemarks: string | null;
  rejectionReason: string | null;
  reviewChecklist: ReviewChecklist | null;
  submittedAt: string;
  updatedAt: string;
  reviewedAt: string | null;
  version: number;
  revisions: SubmissionRevisionRecord[];
  hasPendingWrites?: boolean;
  /** Display-only denormalized snapshot to avoid full studentProfiles scans in admin queues. */
  studentName?: string | null;
  studentEmail?: string | null;
  studentMuId?: string | null;
  studentDepartment?: string | null;
  studentDivision?: string | null;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export function buildDeterministicSubmissionId(enrollmentId: string, dayNumber: number): string {
  return `${enrollmentId}_day_${String(dayNumber).padStart(2, "0")}`;
}

export function mapSubmissionDoc(
  id: string,
  d: Record<string, unknown>,
  hasPendingWrites = false
): DailySubmissionDoc {
  const rawTasks = Array.isArray(d["muLearnTasks"]) ? d["muLearnTasks"] : [];
  const rawRevs = Array.isArray(d["revisions"]) ? d["revisions"] : [];
  const rawAttachments = Array.isArray(d["attachments"]) ? d["attachments"] : [];

  return {
    id,
    uid: String(d["uid"] ?? ""),
    challengeId: String(d["challengeId"] ?? PRIMARY_CHALLENGE_ID),
    enrollmentId: String(d["enrollmentId"] ?? ""),
    assignedMentorId:
      typeof d["assignedMentorId"] === "string" ? d["assignedMentorId"] : null,
    taskHashtag: typeof d["taskHashtag"] === "string" ? d["taskHashtag"] : null,
    taskCatalogVersion:
      typeof d["taskCatalogVersion"] === "string" ? d["taskCatalogVersion"] : null,
    reviewedByRole: typeof d["reviewedByRole"] === "string" ? d["reviewedByRole"] : null,
    dayId: String(d["dayId"] ?? ""),
    dayNumber: Number(d["dayNumber"] ?? 0),
    activityDate: String(d["activityDate"] ?? ""),
    activityDescription: String(d["activityDescription"] ?? ""),
    learningSummary: typeof d["learningSummary"] === "string" ? d["learningSummary"] : null,
    linkedinPostUrl: String(d["linkedinPostUrl"] ?? ""),
    declaredHashtags: Array.isArray(d["hashtags"]) ? d["hashtags"].map(String) : [],
    muLearnTasks: rawTasks.map((t, idx) => {
      const obj = t as Record<string, unknown>;
      return {
        id: typeof obj["id"] === "string" ? obj["id"] : `task_${idx + 1}`,
        title: String(obj["title"] ?? ""),
        taskHashtag: typeof obj["taskHashtag"] === "string" ? obj["taskHashtag"] : null,
        taskUrl: typeof obj["url"] === "string" ? obj["url"] : null,
        description: typeof obj["description"] === "string" ? obj["description"] : null,
      };
    }),
    evidenceIds: Array.isArray(d["evidenceIds"]) ? d["evidenceIds"].map(String) : [],
    attachments: rawAttachments
      .filter((a) => a && typeof a === "object")
      .map((a): AttachmentSummary => {
        const obj = a as Record<string, unknown>;
        const rawStatus = obj["status"];
        const status: AttachmentSummary["status"] =
          rawStatus === "attached" ||
          rawStatus === "validated" ||
          rawStatus === "pending" ||
          rawStatus === "rejected" ||
          rawStatus === "deleted"
            ? rawStatus
            : "validated";
        return {
          fileId: String(obj["fileId"] ?? ""),
          provider: obj["provider"] === "backblaze-b2" ? "backblaze-b2" : "cloudinary",
          objectKey: typeof obj["objectKey"] === "string" ? obj["objectKey"] : null,
          fileName: String(obj["fileName"] ?? "attachment"),
          contentType: String(obj["contentType"] ?? "application/octet-stream"),
          size: Number(obj["size"] ?? 0),
          status,
          uploadedAt: toIso(obj["uploadedAt"]),
        };
      })
      .filter((a) => a.fileId.length > 0),
    additionalEvidenceUrl:
      typeof d["additionalEvidenceUrl"] === "string" ? d["additionalEvidenceUrl"] : null,
    status: (d["status"] as SubmissionVerificationStatus) ?? "pending_review",
    reviewerUid: typeof d["reviewerUid"] === "string" ? d["reviewerUid"] : null,
    reviewerRemarks: typeof d["reviewerRemarks"] === "string" ? d["reviewerRemarks"] : null,
    rejectionReason: typeof d["rejectionReason"] === "string" ? d["rejectionReason"] : null,
    reviewChecklist: (d["reviewChecklist"] as ReviewChecklist | null) ?? null,
    submittedAt: toIso(d["submittedAt"]),
    updatedAt: toIso(d["updatedAt"]),
    reviewedAt: d["reviewedAt"] ? toIso(d["reviewedAt"]) : null,
    version: Number(d["version"] ?? 1),
    revisions: rawRevs.map((r) => {
      const rev = r as Record<string, unknown>;
      const revTasks = Array.isArray(rev["tasks"]) ? rev["tasks"] : [];
      return {
        version: Number(rev["version"] ?? 1),
        activityDescription: String(rev["activityDescription"] ?? ""),
        learningSummary:
          typeof rev["learningSummary"] === "string" ? rev["learningSummary"] : null,
        linkedinPostUrl: String(rev["linkedinPostUrl"] ?? ""),
        declaredHashtags: Array.isArray(rev["declaredHashtags"])
          ? rev["declaredHashtags"].map(String)
          : [],
        tasks: revTasks.map((t, idx) => {
          const obj = t as Record<string, unknown>;
          return {
            id: typeof obj["id"] === "string" ? obj["id"] : `task_${idx + 1}`,
            title: String(obj["title"] ?? ""),
            taskUrl: typeof obj["url"] === "string" ? obj["url"] : null,
            description: typeof obj["description"] === "string" ? obj["description"] : null,
          };
        }),
        editedAt: toIso(rev["editedAt"]),
      };
    }),
    hasPendingWrites,
    studentName: typeof d["studentName"] === "string" ? d["studentName"] : null,
    studentEmail: typeof d["studentEmail"] === "string" ? d["studentEmail"] : null,
    studentMuId: typeof d["studentMuId"] === "string" ? d["studentMuId"] : null,
    studentDepartment: typeof d["studentDepartment"] === "string" ? d["studentDepartment"] : null,
    studentDivision: typeof d["studentDivision"] === "string" ? d["studentDivision"] : null,
  };
}

export async function fetchStudentSubmissions(
  db: Firestore,
  enrollmentId: string,
  uid: string
): Promise<DailySubmissionDoc[]> {
  const q = query(
    collection(db, "submissions"),
    where("uid", "==", uid),
    where("enrollmentId", "==", enrollmentId),
    limit(35)
  );
  const snap = await getDocs(q);
  // Ignore uncommitted local offline writes when treating records as server-confirmed
  return snap.docs
    .filter((d) => !d.metadata.hasPendingWrites)
    .map((d) => mapSubmissionDoc(d.id, d.data() as Record<string, unknown>, false))
    .sort((a, b) => b.dayNumber - a.dayNumber);
}

export async function fetchSubmissionDetail(
  db: Firestore,
  submissionId: string
): Promise<DailySubmissionDoc | null> {
  const snap = await getDoc(doc(db, "submissions", submissionId));
  if (!snap.exists() || snap.metadata.hasPendingWrites) return null;
  return mapSubmissionDoc(snap.id, snap.data() as Record<string, unknown>, false);
}

export async function submitDailyActivity(params: {
  db: Firestore;
  uid: string;
  enrollmentId: string;
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
  goalStatus: "pending_review" | "approved" | "rejected" | null;
  input: unknown;
  existingSubmissions?: DailySubmissionDoc[];
  studentDisplay?: StudentDisplaySnapshot;
  attachment?: AttachmentSummary | null;
}): Promise<DailySubmissionDoc> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error(
      "You are offline. Your form draft is saved locally, and offline writes cannot be confirmed as submitted."
    );
  }

  const parsed = dailySubmissionSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid daily submission fields.");
  }

  if (params.goalStatus !== "approved") {
    throw new Error(
      "Daily submissions unlock only after your personal goal is approved by µLearn SBC."
    );
  }

  const nowMs = Date.now();
  const activeDay = findActiveSubmissionDay(params.schedule, nowMs);
  if (!activeDay) {
    throw new Error("No daily submission window is open right now.");
  }

  const existingSubs =
    params.existingSubmissions ??
    (await fetchStudentSubmissions(params.db, params.enrollmentId, params.uid));
  const consistency = evaluateParticipantConsistency({
    schedule: params.schedule,
    submissions: existingSubs.map((s) => ({
      challengeDayId: s.dayId,
      dayNumber: s.dayNumber,
      verificationStatus: s.status,
      taskCount: s.muLearnTasks.length,
    })),
    goalStatus: params.goalStatus,
    nowMs,
    timeZone: params.challenge.timezone,
  });

  if (
    consistency.eligibilityStatus === "disqualified" &&
    !params.challenge.config.allowDisqualifiedSubmissions
  ) {
    throw new Error(
      "Your consistency streak ended on a missed day and further submissions are disabled for this cohort."
    );
  }

  const data = parsed.data;
  if (!hasAllRequiredHashtags(data.declaredHashtags, params.challenge.requiredHashtags)) {
    throw new Error(
      `Declare all required programme hashtags: ${params.challenge.requiredHashtags.join(", ")}`
    );
  }

  const submissionId = buildDeterministicSubmissionId(params.enrollmentId, activeDay.dayNumber);
  const subRef = doc(params.db, "submissions", submissionId);

  const tasks = data.tasks.map((t, i) => ({
    id: `task_${i + 1}`,
    title: t.title,
    url: t.taskUrl || null,
    description: t.description || null,
  }));

  const initialRevision: SubmissionRevisionRecord = {
    version: 1,
    activityDescription: data.activityDescription,
    learningSummary: data.learningSummary || null,
    linkedinPostUrl: data.linkedinPostUrl,
    declaredHashtags: data.declaredHashtags,
    tasks: tasks.map((t) => ({
      id: t.id,
      title: t.title,
      taskUrl: t.url,
      description: t.description,
    })),
    editedAt: new Date().toISOString(),
  };

  await runTransaction(params.db, async (tx) => {
    const existing = await tx.get(subRef);
    if (existing.exists()) {
      throw new Error("A submission for this challenge day has already been recorded.");
    }

    if (data.evidenceFileId) {
      const evRef = doc(params.db, "evidence", data.evidenceFileId);
      const evSnap = await tx.get(evRef);
      if (!evSnap.exists()) {
        throw new Error("Referenced supporting evidence was not found.");
      }
      const evData = evSnap.data() as Record<string, unknown>;
      if (
        evData["ownerUid"] !== params.uid ||
        evData["status"] === "deleted" ||
        evData["status"] === "rejected" ||
        evData["status"] === "pending"
      ) {
        throw new Error("Supporting evidence must be verified and owned by your account.");
      }
      tx.update(evRef, {
        submissionId,
        status: "attached",
      });
    }

    const embeddedAttachments: AttachmentSummary[] =
      params.attachment && data.evidenceFileId === params.attachment.fileId
        ? [
            {
              fileId: params.attachment.fileId,
              provider: params.attachment.provider,
              objectKey: params.attachment.objectKey ?? null,
              fileName: params.attachment.fileName,
              contentType: params.attachment.contentType,
              size: params.attachment.size,
              status: "attached",
              uploadedAt: params.attachment.uploadedAt,
            },
          ]
        : [];

    tx.set(subRef, {
      id: submissionId,
      uid: params.uid,
      challengeId: params.challenge.id,
      enrollmentId: params.enrollmentId,
      dayId: activeDay.id,
      dayNumber: activeDay.dayNumber,
      activityDate: activeDay.activityDate,
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      hashtags: data.declaredHashtags,
      muLearnTasks: tasks,
      evidenceIds: data.evidenceFileId ? [data.evidenceFileId] : [],
      attachments: embeddedAttachments,
      additionalEvidenceUrl: data.additionalEvidenceUrl || null,
      status: "pending_review",
      reviewerUid: null,
      reviewerRemarks: null,
      rejectionReason: null,
      reviewChecklist: null,
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedAt: null,
      version: 1,
      revisions: [initialRevision],
      ...(params.studentDisplay
        ? {
            studentName: params.studentDisplay.studentName ?? null,
            studentEmail: params.studentDisplay.studentEmail ?? null,
            studentMuId: params.studentDisplay.studentMuId ?? null,
            studentDepartment: params.studentDisplay.studentDepartment ?? null,
            studentDivision: params.studentDisplay.studentDivision ?? null,
          }
        : {}),
    });
  });

  // Ensure server acknowledgement before confirming to student (no offline false success)
  await waitForPendingWrites(params.db);

  const committedSnap = await getDoc(subRef);
  if (!committedSnap.exists() || committedSnap.metadata.hasPendingWrites) {
    throw new Error(
      "Submission could not be confirmed by the server yet. Verify your connection and check history before retrying."
    );
  }

  await setDoc(
    doc(params.db, "notifications", params.uid, "items", `sub_confirmed_${submissionId}`),
    {
      type: "submission_confirmed",
      title: `Day ${activeDay.dayNumber} submission received`,
      message: `Your Day ${activeDay.dayNumber} activity (${activeDay.activityDate}) has been committed and is pending µLearn SBC review.`,
      resourceType: "submission",
      resourceId: submissionId,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    }
  );

  return mapSubmissionDoc(committedSnap.id, committedSnap.data() as Record<string, unknown>, false);
}

export async function editDailySubmissionInWindow(params: {
  db: Firestore;
  uid: string;
  submissionId: string;
  challenge: ChallengeSummary;
  schedule: ChallengeDaySchedule[];
  input: unknown;
}): Promise<DailySubmissionDoc> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("You are offline. Cannot confirm submission update.");
  }

  const parsed = dailySubmissionSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid submission update fields.");
  }

  const data = parsed.data;
  if (!hasAllRequiredHashtags(data.declaredHashtags, params.challenge.requiredHashtags)) {
    throw new Error(
      `Declare all required programme hashtags: ${params.challenge.requiredHashtags.join(", ")}`
    );
  }

  const subRef = doc(params.db, "submissions", params.submissionId);

  await runTransaction(params.db, async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists()) throw new Error("Submission not found.");
    const current = mapSubmissionDoc(snap.id, snap.data() as Record<string, unknown>);
    if (current.uid !== params.uid) {
      throw new Error("You cannot edit another participant's submission.");
    }
    if (current.status === "verified") {
      throw new Error("Verified submissions cannot be edited.");
    }

    const daySchedule = params.schedule.find((d) => d.id === current.dayId);
    if (!daySchedule || !isWindowOpen(daySchedule, Date.now())) {
      throw new Error("The submission window for this challenge day has closed.");
    }

    const nextVersion = current.version + 1;
    const tasks = data.tasks.map((t, i) => ({
      id: `task_${i + 1}`,
      title: t.title,
      url: t.taskUrl || null,
      description: t.description || null,
    }));

    const nextRev: SubmissionRevisionRecord = {
      version: nextVersion,
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      declaredHashtags: data.declaredHashtags,
      tasks: tasks.map((t) => ({
        id: t.id,
        title: t.title,
        taskUrl: t.url,
        description: t.description,
      })),
      editedAt: new Date().toISOString(),
    };

    tx.update(subRef, {
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      hashtags: data.declaredHashtags,
      muLearnTasks: tasks,
      additionalEvidenceUrl: data.additionalEvidenceUrl || null,
      status: "pending_review",
      updatedAt: serverTimestamp(),
      version: nextVersion,
      revisions: [nextRev, ...current.revisions].slice(0, 15),
    });
  });

  await waitForPendingWrites(params.db);
  const refreshed = await fetchSubmissionDetail(params.db, params.submissionId);
  return refreshed!;
}
