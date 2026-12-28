import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { z } from "zod";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  jsonResponse,
  NotFoundError,
} from "../worker/lib/errors";
import { dailySubmissionSchema, hasAllRequiredHashtags } from "../shared/validation/schemas";
import { requireVerifiedAdminCaller } from "./auth";
import { getFirebaseAdminDb } from "./firebase-admin";
import { allocateStudentToLeastLoadedMentor } from "./mentor-allocation";
import { validateOfficialTaskHashtag } from "./task-catalog";

const DEFAULT_CHALLENGE_ID = "audere-26";
const DEFAULT_REQUIRED_HASHTAGS = ["#uMENT", "#uLearnSBC", "#AUDERE26"];

function toMillis(val: unknown): number | null {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === "string") {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

function buildSubmissionId(enrollmentId: string, dayNumber: number): string {
  return `${enrollmentId}_day_${String(dayNumber).padStart(2, "0")}`;
}

const createSubmissionBodySchema = dailySubmissionSchema.extend({
  challengeId: z.string().trim().min(2).max(80).optional().default(DEFAULT_CHALLENGE_ID),
});

const updateSubmissionBodySchema = dailySubmissionSchema.extend({
  submissionId: z.string().trim().min(4).max(160),
});

/**
 * POST /api/submissions/create
 * Authoritative trusted submission creation endpoint.
 * Enforces: auth, student role, approved goal, server IST window, official CSV task hashtag
 * allowlist, required LinkedIn programme hashtags, evidence ownership, duplicate prevention,
 * mentor assignment snapshot, and atomic Firestore commit.
 */
export async function handleCreateSubmission(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  if (caller.role !== "user") {
    throw new ForbiddenError(
      "STUDENT_ONLY",
      "Only registered student accounts can submit daily challenge activities."
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = createSubmissionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid daily submission fields.",
      { issues: parsed.error.flatten().fieldErrors }
    );
  }

  const data = parsed.data;
  const challengeId = data.challengeId || DEFAULT_CHALLENGE_ID;
  const enrollmentId = `${challengeId}_${caller.uid}`;

  // Authoritative backend official µLearn task hashtag validation (fails safely if catalog missing/empty)
  let catalogVersion = "";
  const validatedTasks = data.tasks.map((t, i) => {
    const check = validateOfficialTaskHashtag(t.taskHashtag);
    catalogVersion = check.catalogVersion;
    return {
      id: `task_${i + 1}`,
      title: t.title,
      taskHashtag: check.canonicalHashtag,
      url: t.taskUrl || null,
      description: t.description || null,
    };
  });

  const db = getFirebaseAdminDb(env);
  const nowMs = Date.now();

  const [challengeSnap, daysSnap, userSnap, profileSnap, goalSnap] = await Promise.all([
    db.collection("challenges").doc(challengeId).get(),
    db.collection("challenges").doc(challengeId).collection("days").get(),
    db.collection("users").doc(caller.uid).get(),
    db.collection("studentProfiles").doc(caller.uid).get(),
    db.collection("personalGoals").doc(enrollmentId).get(),
  ]);

  const challengeData = (challengeSnap.data() ?? {}) as Record<string, unknown>;
  const requiredHashtags = Array.isArray(challengeData["requiredHashtags"])
    ? challengeData["requiredHashtags"].map(String)
    : DEFAULT_REQUIRED_HASHTAGS;

  if (!hasAllRequiredHashtags(data.declaredHashtags, requiredHashtags)) {
    throw new BadRequestError(
      `Declare all required programme hashtags: ${requiredHashtags.join(", ")}`
    );
  }

  if (!goalSnap.exists || (goalSnap.data() ?? {})["verificationStatus"] !== "approved") {
    throw new ForbiddenError(
      "GOAL_NOT_APPROVED",
      "Daily submissions unlock only after your personal goal is approved."
    );
  }

  // Locate active IST submission window using authoritative server time
  const activeDayDoc = daysSnap.docs.find((d) => {
    const dd = (d.data() ?? {}) as Record<string, unknown>;
    const openMs = toMillis(dd["submissionOpenAt"]);
    const closeMs = toMillis(dd["effectiveCloseAt"] ?? dd["submissionCloseAt"]);
    return openMs !== null && closeMs !== null && nowMs >= openMs && nowMs < closeMs;
  });

  if (!activeDayDoc) {
    throw new ForbiddenError(
      "WINDOW_CLOSED",
      "No daily submission window is open right now."
    );
  }

  const dayData = (activeDayDoc.data() ?? {}) as Record<string, unknown>;
  const dayId = activeDayDoc.id;
  const dayNumber = Number(dayData["dayNumber"] ?? 0);
  const activityDate = String(dayData["activityDate"] ?? "");

  // Check cohort missed-day policy
  const config = (challengeData["config"] ?? {}) as Record<string, unknown>;
  const allowDisqualified = config["allowDisqualifiedSubmissions"] === true;
  if (!allowDisqualified) {
    const pastClosedDays = daysSnap.docs.filter((d) => {
      const dd = (d.data() ?? {}) as Record<string, unknown>;
      const closeMs = toMillis(dd["effectiveCloseAt"] ?? dd["submissionCloseAt"]);
      return closeMs !== null && nowMs >= closeMs;
    });
    if (pastClosedDays.length > 0) {
      const existingSubsSnap = await db
        .collection("submissions")
        .where("uid", "==", caller.uid)
        .where("enrollmentId", "==", enrollmentId)
        .get();
      const submittedDayIds = new Set(
        existingSubsSnap.docs.map((s) => String((s.data() ?? {})["dayId"] ?? ""))
      );
      const hasMissed = pastClosedDays.some((d) => !submittedDayIds.has(d.id));
      if (hasMissed) {
        throw new ForbiddenError(
          "DISQUALIFIED",
          "Your consistency streak ended on a missed day and further submissions are disabled for this cohort."
        );
      }
    }
  }

  const userData = (userSnap.data() ?? {}) as Record<string, unknown>;
  const profileData = (profileSnap.data() ?? {}) as Record<string, unknown>;
  let assignedMentorId =
    typeof userData["assignedMentorId"] === "string" && userData["assignedMentorId"].trim()
      ? userData["assignedMentorId"].trim()
      : null;

  // If an existing pre-mentor student submits while unassigned and active mentors exist,
  // auto-allocate them safely to the least-loaded active mentor before recording the submission.
  if (!assignedMentorId) {
    try {
      const alloc = await allocateStudentToLeastLoadedMentor({
        db,
        studentUid: caller.uid,
        challengeId,
      });
      assignedMentorId = alloc.assignedMentorId;
    } catch {
      // Keep null fallback cleanly if allocation cannot run
    }
  }

  const submissionId = buildSubmissionId(enrollmentId, dayNumber);
  const subRef = db.collection("submissions").doc(submissionId);
  const notifRef = db
    .collection("notifications")
    .doc(caller.uid)
    .collection("items")
    .doc(`sub_confirmed_${submissionId}`);

  const primaryTaskHashtag = validatedTasks[0]?.taskHashtag ?? "";

  const nowIso = new Date(nowMs).toISOString();
  const initialRevision = {
    version: 1,
    activityDescription: data.activityDescription,
    learningSummary: data.learningSummary || null,
    linkedinPostUrl: data.linkedinPostUrl,
    declaredHashtags: data.declaredHashtags,
    tasks: validatedTasks.map((t) => ({
      id: t.id,
      title: t.title,
      taskHashtag: t.taskHashtag,
      taskUrl: t.url,
      description: t.description,
    })),
    editedAt: nowIso,
  };

  let createdAttachment: Record<string, unknown> | null = null;

  await db.runTransaction(async (tx) => {
    const existing = await tx.get(subRef);
    if (existing.exists) {
      throw new ConflictError(
        "DUPLICATE_SUBMISSION",
        "A submission for this challenge day has already been recorded."
      );
    }

    // Perform ALL reads before any writes (Firestore transaction requirement)
    const evRef = data.evidenceFileId ? db.collection("evidence").doc(data.evidenceFileId) : null;
    const mentorRef = assignedMentorId ? db.collection("mentors").doc(assignedMentorId) : null;
    const [evSnap, mentorSnap] = await Promise.all([
      evRef ? tx.get(evRef) : Promise.resolve(null),
      mentorRef ? tx.get(mentorRef) : Promise.resolve(null),
    ]);

    if (evRef && evSnap) {
      if (!evSnap.exists) {
        throw new BadRequestError("Referenced supporting evidence was not found.");
      }
      const evData = (evSnap.data() ?? {}) as Record<string, unknown>;
      if (
        evData["ownerUid"] !== caller.uid ||
        evData["status"] !== "validated"
      ) {
        throw new BadRequestError(
          "Supporting evidence must be verified and owned by your account."
        );
      }
      tx.update(evRef, {
        submissionId,
        status: "attached",
        updatedAt: FieldValue.serverTimestamp(),
      });
      createdAttachment = {
        fileId: evSnap.id,
        provider: evData["provider"] === "backblaze-b2" ? "backblaze-b2" : "cloudinary",
        objectKey: typeof evData["objectKey"] === "string" ? evData["objectKey"] : null,
        fileName: String(evData["fileName"] ?? evData["originalFilename"] ?? "attachment"),
        contentType: String(evData["contentType"] ?? "application/octet-stream"),
        size: Number(evData["size"] ?? evData["bytes"] ?? 0),
        status: "attached",
        uploadedAt: toIso(evData["validatedAt"] ?? evData["createdAt"]),
      };
    }

    tx.set(subRef, {
      id: submissionId,
      uid: caller.uid,
      studentId: caller.uid,
      challengeId,
      enrollmentId,
      assignedMentorId,
      dayId,
      dayNumber,
      activityDate,
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      hashtags: data.declaredHashtags,
      taskHashtag: primaryTaskHashtag,
      taskCatalogVersion: catalogVersion,
      muLearnTasks: validatedTasks,
      evidenceIds: data.evidenceFileId ? [data.evidenceFileId] : [],
      attachments: createdAttachment ? [createdAttachment] : [],
      additionalEvidenceUrl: data.additionalEvidenceUrl || null,
      status: "pending_review",
      reviewerUid: null,
      reviewedBy: null,
      reviewedByRole: null,
      reviewerRemarks: null,
      reviewRemarks: null,
      rejectionReason: null,
      reviewChecklist: null,
      submittedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      reviewedAt: null,
      version: 1,
      revisions: [initialRevision],
      studentName: typeof userData["displayName"] === "string" ? userData["displayName"] : null,
      studentEmail: typeof userData["email"] === "string" ? userData["email"] : caller.email,
      studentMuId: typeof profileData["muId"] === "string" ? profileData["muId"] : null,
      studentDepartment:
        typeof profileData["department"] === "string" ? profileData["department"] : null,
      studentDivision:
        typeof profileData["division"] === "string" ? profileData["division"] : null,
    });

    if (mentorRef && mentorSnap?.exists) {
      tx.update(mentorRef, {
        pendingSubmissionCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    tx.set(notifRef, {
      type: "submission_confirmed",
      title: `Day ${dayNumber} submission received`,
      message: `Your Day ${dayNumber} activity (${activityDate}) has been committed and is pending review.`,
      resourceType: "submission",
      resourceId: submissionId,
      isRead: false,
      readAt: null,
      createdAt: FieldValue.serverTimestamp(),
    });
  });

  const committed = await subRef.get();
  return jsonResponse(
    {
      submission: {
        id: submissionId,
        ...(committed.data() ?? {}),
        submittedAt: toIso((committed.data() ?? {})["submittedAt"]),
        updatedAt: toIso((committed.data() ?? {})["updatedAt"]),
      },
      catalogVersion,
    },
    201,
    requestId
  );
}

/**
 * POST /api/submissions/update
 * Trusted in-window edit endpoint enforcing official CSV µLearn task hashtag validation.
 */
export async function handleUpdateSubmission(
  request: Request,
  requestId: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<Response> {
  const caller = await requireVerifiedAdminCaller(request, env);
  if (caller.role !== "user") {
    throw new ForbiddenError("STUDENT_ONLY", "Only owning students can edit their submissions.");
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = updateSubmissionBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    throw new BadRequestError(
      parsed.error.issues[0]?.message || "Invalid submission update fields.",
      { issues: parsed.error.flatten().fieldErrors }
    );
  }

  const data = parsed.data;

  // Validate official µLearn task hashtags authoritatively on the server
  let catalogVersion = "";
  const validatedTasks = data.tasks.map((t, i) => {
    const check = validateOfficialTaskHashtag(t.taskHashtag);
    catalogVersion = check.catalogVersion;
    return {
      id: `task_${i + 1}`,
      title: t.title,
      taskHashtag: check.canonicalHashtag,
      url: t.taskUrl || null,
      description: t.description || null,
    };
  });

  const db = getFirebaseAdminDb(env);
  const subRef = db.collection("submissions").doc(data.submissionId);
  const nowMs = Date.now();

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(subRef);
    if (!snap.exists) {
      throw new NotFoundError("Submission not found.");
    }
    const cur = (snap.data() ?? {}) as Record<string, unknown>;
    if (cur["uid"] !== caller.uid) {
      throw new ForbiddenError("FORBIDDEN", "You cannot edit another participant's submission.");
    }
    if (cur["status"] === "verified") {
      throw new ForbiddenError("SUBMISSION_LOCKED", "Verified submissions cannot be edited.");
    }

    const challengeId = String(cur["challengeId"] ?? DEFAULT_CHALLENGE_ID);
    const dayId = String(cur["dayId"] ?? "");
    const [challengeSnap, daySnap] = await Promise.all([
      tx.get(db.collection("challenges").doc(challengeId)),
      tx.get(db.collection("challenges").doc(challengeId).collection("days").doc(dayId)),
    ]);

    const challengeData = (challengeSnap.data() ?? {}) as Record<string, unknown>;
    const requiredHashtags = Array.isArray(challengeData["requiredHashtags"])
      ? challengeData["requiredHashtags"].map(String)
      : DEFAULT_REQUIRED_HASHTAGS;

    if (!hasAllRequiredHashtags(data.declaredHashtags, requiredHashtags)) {
      throw new BadRequestError(
        `Declare all required programme hashtags: ${requiredHashtags.join(", ")}`
      );
    }

    const dayData = (daySnap.data() ?? {}) as Record<string, unknown>;
    const openMs = toMillis(dayData["submissionOpenAt"]);
    const closeMs = toMillis(dayData["effectiveCloseAt"] ?? dayData["submissionCloseAt"]);
    if (!daySnap.exists || openMs === null || closeMs === null || nowMs < openMs || nowMs >= closeMs) {
      throw new ForbiddenError(
        "WINDOW_CLOSED",
        "The submission window for this challenge day has closed."
      );
    }

    const prevStatus = String(cur["status"] ?? "pending_review");
    const nextVersion = Number(cur["version"] ?? 1) + 1;
    const prevRevs = Array.isArray(cur["revisions"]) ? cur["revisions"] : [];

    // Read mentor doc BEFORE any tx.update (Firestore transaction requirement)
    const assignedMentorId =
      typeof cur["assignedMentorId"] === "string" && cur["assignedMentorId"].trim()
        ? cur["assignedMentorId"].trim()
        : null;
    const mentorRef =
      prevStatus === "rejected" && assignedMentorId
        ? db.collection("mentors").doc(assignedMentorId)
        : null;
    const mentorSnap = mentorRef ? await tx.get(mentorRef) : null;

    const nextRev = {
      version: nextVersion,
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      declaredHashtags: data.declaredHashtags,
      tasks: validatedTasks.map((t) => ({
        id: t.id,
        title: t.title,
        taskHashtag: t.taskHashtag,
        taskUrl: t.url,
        description: t.description,
      })),
      editedAt: new Date(nowMs).toISOString(),
    };

    tx.update(subRef, {
      activityDescription: data.activityDescription,
      learningSummary: data.learningSummary || null,
      linkedinPostUrl: data.linkedinPostUrl,
      hashtags: data.declaredHashtags,
      taskHashtag: validatedTasks[0]?.taskHashtag ?? "",
      taskCatalogVersion: catalogVersion,
      muLearnTasks: validatedTasks,
      additionalEvidenceUrl: data.additionalEvidenceUrl || null,
      status: "pending_review",
      updatedAt: FieldValue.serverTimestamp(),
      version: nextVersion,
      revisions: [nextRev, ...prevRevs].slice(0, 15),
    });

    // If student corrected a rejected submission back into pending_review, bump mentor pending count
    if (mentorRef && mentorSnap?.exists) {
      tx.update(mentorRef, {
        pendingSubmissionCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  });

  const refreshed = await subRef.get();
  return jsonResponse(
    {
      submission: {
        id: refreshed.id,
        ...(refreshed.data() ?? {}),
        submittedAt: toIso((refreshed.data() ?? {})["submittedAt"]),
        updatedAt: toIso((refreshed.data() ?? {})["updatedAt"]),
      },
      catalogVersion,
    },
    200,
    requestId
  );
}
