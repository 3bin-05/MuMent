import { ForbiddenError, UnauthorizedError } from "../worker/lib/errors";
import { getFirebaseAdminAuth, getFirebaseAdminDb } from "./firebase-admin";
import type { UserRole } from "../shared/types/domain";

export interface VerifiedAdminCaller {
  uid: string;
  email: string;
  role: UserRole;
  accountStatus: "active" | "disabled";
}

function extractBearerToken(request: Request): string {
  const authHeader = request.headers.get("Authorization");
  if (!authHeader) {
    throw new UnauthorizedError("AUTH_REQUIRED", "Missing Authorization header.");
  }
  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token?.trim()) {
    throw new UnauthorizedError("AUTH_REQUIRED", "Invalid Bearer authorization token.");
  }
  return token.trim();
}

/**
 * Verifies the Firebase ID token using Firebase Admin SDK and reads authoritative
 * `role` and `accountStatus` from Firestore (never trusts client-supplied uid/role).
 */
export async function requireVerifiedAdminCaller(
  request: Request,
  env: NodeJS.ProcessEnv = process.env
): Promise<VerifiedAdminCaller> {
  const idToken = extractBearerToken(request);
  const adminAuth = getFirebaseAdminAuth(env);

  let uid = "";
  let email = "";
  try {
    const decoded = await adminAuth.verifyIdToken(idToken, true);
    if (!decoded.uid) {
      throw new UnauthorizedError("INVALID_TOKEN", "Missing Firebase subject.");
    }
    uid = decoded.uid;
    email = decoded.email ?? "";
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError(
      "SESSION_EXPIRED",
      "Your authentication session is invalid or expired. Please sign in again."
    );
  }

  const db = getFirebaseAdminDb(env);
  const userSnap = await db.collection("users").doc(uid).get();
  if (!userSnap.exists) {
    throw new ForbiddenError("ACCOUNT_NOT_PROVISIONED", "User profile document not found.");
  }

  const data = (userSnap.data() ?? {}) as Record<string, unknown>;
  const rawRole = data["role"];
  const role: UserRole =
    rawRole === "admin" ? "admin" : rawRole === "mentor" ? "mentor" : "user";
  const accountStatus = data["accountStatus"] === "disabled" ? "disabled" : "active";

  if (accountStatus !== "active") {
    throw new ForbiddenError(
      "ACCOUNT_DISABLED",
      "Your account has been disabled. Contact µLearn SBC coordinators."
    );
  }

  return { uid, email, role, accountStatus };
}

/**
 * Asserts caller is an active admin, or an active mentor whose `mentors/{uid}` record
 * is currently active (protects against stale sessions immediately after deactivation/demotion).
 */
export async function requireActiveReviewer(
  caller: VerifiedAdminCaller,
  env: NodeJS.ProcessEnv = process.env
): Promise<{ isAdmin: boolean; isMentor: boolean }> {
  if (caller.role === "admin") {
    return { isAdmin: true, isMentor: false };
  }
  if (caller.role !== "mentor") {
    throw new ForbiddenError(
      "REVIEWER_REQUIRED",
      "Only authorized mentors or administrators can perform this action."
    );
  }
  const db = getFirebaseAdminDb(env);
  const mentorSnap = await db.collection("mentors").doc(caller.uid).get();
  const mentorData = (mentorSnap.data() ?? {}) as Record<string, unknown>;
  if (!mentorSnap.exists || mentorData["isActive"] !== true) {
    throw new ForbiddenError(
      "MENTOR_INACTIVE",
      "Your mentor access is currently inactive. Contact µLearn SBC administrators."
    );
  }
  return { isAdmin: false, isMentor: true };
}

export function requireAdmin(caller: VerifiedAdminCaller): void {
  if (caller.role !== "admin") {
    throw new ForbiddenError(
      "ADMIN_REQUIRED",
      "Administrator privileges are required for this operation."
    );
  }
}
