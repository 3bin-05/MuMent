import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  type Firestore,
} from "firebase/firestore";
import { getAcademicYearForSemester, POLICY_VERSION } from "@shared/constants/programme";
import {
  normalizeEmail,
  normalizeMuId,
  onboardingRegistrationSchema,
  profileUpdateSchema,
} from "@shared/validation/schemas";
import { PRIMARY_CHALLENGE_ID } from "@/services/challenge.service";
import type { StudentProfile } from "@shared/types/domain";

export function buildSearchTokens(values: Array<string | null | undefined>): string[] {
  const tokens = new Set<string>();
  for (const val of values) {
    if (!val) continue;
    const lower = val.trim().toLowerCase();
    for (const part of lower.split(/[\s@._-]+/).filter((p) => p.length >= 2)) {
      for (let i = 2; i <= Math.min(part.length, 15); i++) {
        tokens.add(part.slice(0, i));
      }
    }
    if (lower.length >= 2 && lower.length <= 40) {
      tokens.add(lower);
    }
  }
  return Array.from(tokens).slice(0, 40);
}

function toIso(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return null;
}

export function mapStudentProfileDoc(uid: string, d: Record<string, unknown>): StudentProfile {
  return {
    id: uid,
    userId: uid,
    department: String(d["department"] ?? ""),
    semester: typeof d["semester"] === "string" ? d["semester"] : null,
    division: String(d["division"] ?? ""),
    academicYear: typeof d["academicYear"] === "string" ? d["academicYear"] : null,
    muId: String(d["muId"] ?? ""),
    normalizedMuId: String(d["normalizedMuId"] ?? ""),
    linkedinUrl: String(d["linkedinUrl"] ?? ""),
    contactNumber: String(d["contactNumber"] ?? ""),
    profileCompleted: true,
    rulesAcknowledged: d["rulesAcknowledged"] === true,
    acknowledgedAt: toIso(d["acknowledgedAt"]),
    policyVersion: String(d["policyVersion"] ?? POLICY_VERSION),
  };
}

export async function fetchStudentProfile(
  db: Firestore,
  uid: string
): Promise<StudentProfile | null> {
  const snap = await getDoc(doc(db, "studentProfiles", uid));
  if (!snap.exists()) return null;
  return mapStudentProfileDoc(uid, snap.data() as Record<string, unknown>);
}

export async function completeStudentOnboarding(params: {
  db: Firestore;
  uid: string;
  email: string;
  currentPhotoUrl: string | null;
  input: unknown;
  avatarUrlOverride?: string | null;
}): Promise<StudentProfile> {
  const parsed = onboardingRegistrationSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid onboarding registration details.");
  }

  const data = parsed.data;
  const normalizedMuId = normalizeMuId(data.muId);
  const derivedAcademicYear = getAcademicYearForSemester(data.semester) || data.academicYear || null;
  const enrollmentId = `${PRIMARY_CHALLENGE_ID}_${params.uid}`;
  const finalAvatarUrl =
    !data.useOAuthAvatar && params.avatarUrlOverride
      ? params.avatarUrlOverride
      : params.currentPhotoUrl;

  const userRef = doc(params.db, "users", params.uid);
  const profileRef = doc(params.db, "studentProfiles", params.uid);
  const muIdRef = doc(params.db, "muIdRegistry", normalizedMuId);
  const enrollmentRef = doc(params.db, "enrollments", enrollmentId);
  const notifRef = doc(
    params.db,
    "notifications",
    params.uid,
    "items",
    `reg_complete_${PRIMARY_CHALLENGE_ID}`
  );

  await runTransaction(params.db, async (tx) => {
    const [existingProfile, existingMuId, existingEnrollment] = await Promise.all([
      tx.get(profileRef),
      tx.get(muIdRef),
      tx.get(enrollmentRef),
    ]);

    if (existingProfile.exists()) {
      throw new Error("Student onboarding has already been completed.");
    }
    if (existingMuId.exists()) {
      throw new Error("This µ-ID is already registered to another participant.");
    }

    const searchTokens = buildSearchTokens([
      data.fullName,
      params.email,
      data.muId,
      data.contactNumber,
    ]);

    tx.set(muIdRef, {
      uid: params.uid,
      muId: data.muId.trim(),
      createdAt: serverTimestamp(),
    });

    tx.set(profileRef, {
      uid: params.uid,
      fullName: data.fullName,
      email: params.email,
      normalizedEmail: normalizeEmail(params.email),
      department: data.department,
      semester: data.semester,
      division: data.division,
      academicYear: derivedAcademicYear,
      muId: data.muId.trim(),
      normalizedMuId,
      linkedinUrl: data.linkedinUrl,
      contactNumber: data.contactNumber.trim(),
      avatarUrl: finalAvatarUrl ?? null,
      avatarEvidenceId: data.avatarEvidenceId ?? null,
      rulesAcknowledged: true,
      acknowledgedAt: serverTimestamp(),
      policyVersion: POLICY_VERSION,
      searchTokens,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (!existingEnrollment.exists()) {
      tx.set(enrollmentRef, {
        id: enrollmentId,
        uid: params.uid,
        challengeId: PRIMARY_CHALLENGE_ID,
        enrollmentStatus: "active",
        enrolledAt: serverTimestamp(),
        eligibilityStatus: "not_started",
      });
    }

    // Allowlisted user document update — NEVER modifies `role` or `accountStatus`
    tx.update(userRef, {
      displayName: data.fullName,
      photoURL: finalAvatarUrl ?? null,
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });

    tx.set(notifRef, {
      type: "registration_completed",
      title: "Welcome to µMENT",
      message:
        "Your AUDERE ’26 registration is complete. Next step: submit your 30-day personal goal for µLearn SBC review.",
      resourceType: "enrollment",
      resourceId: enrollmentId,
      isRead: false,
      readAt: null,
      createdAt: serverTimestamp(),
    });
  });

  return {
    id: params.uid,
    userId: params.uid,
    department: data.department,
    semester: data.semester,
    division: data.division,
    academicYear: derivedAcademicYear,
    muId: data.muId.trim(),
    normalizedMuId,
    linkedinUrl: data.linkedinUrl,
    contactNumber: data.contactNumber.trim(),
    profileCompleted: true,
    rulesAcknowledged: true,
    acknowledgedAt: new Date().toISOString(),
    policyVersion: POLICY_VERSION,
  };
}

export async function updateStudentProfileDetails(params: {
  db: Firestore;
  uid: string;
  email: string;
  muId: string;
  input: unknown;
  avatarUrlOverride?: string | null;
}): Promise<void> {
  const parsed = profileUpdateSchema.safeParse(params.input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || "Invalid profile update fields.");
  }

  const data = parsed.data;
  const profileRef = doc(params.db, "studentProfiles", params.uid);
  const userRef = doc(params.db, "users", params.uid);

  const profileUpdates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (data.fullName !== undefined) {
    profileUpdates["fullName"] = data.fullName;
    profileUpdates["searchTokens"] = buildSearchTokens([data.fullName, params.email, params.muId]);
  }
  if (data.department !== undefined) profileUpdates["department"] = data.department;
  if (data.division !== undefined) profileUpdates["division"] = data.division;
  if (data.academicYear !== undefined) profileUpdates["academicYear"] = data.academicYear || null;
  if (data.linkedinUrl !== undefined) profileUpdates["linkedinUrl"] = data.linkedinUrl;
  if (data.contactNumber !== undefined) {
    profileUpdates["contactNumber"] = data.contactNumber.trim();
  }
  if (data.avatarEvidenceId !== undefined) {
    profileUpdates["avatarEvidenceId"] = data.avatarEvidenceId;
  }
  if (params.avatarUrlOverride) {
    profileUpdates["avatarUrl"] = params.avatarUrlOverride;
  }

  await updateDoc(profileRef, profileUpdates);

  if (data.fullName !== undefined || params.avatarUrlOverride) {
    await updateDoc(userRef, {
      ...(data.fullName !== undefined ? { displayName: data.fullName } : {}),
      ...(params.avatarUrlOverride ? { photoURL: params.avatarUrlOverride } : {}),
      updatedAt: serverTimestamp(),
    });
  }
}
