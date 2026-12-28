import {
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from "firebase/auth";
import {
  doc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  Timestamp,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { createGoogleProvider } from "@/lib/firebase/auth";
import type { AppUser, UserRole } from "@shared/types/domain";
import { normalizeEmail } from "@shared/validation/schemas";

export function mapFirebaseAuthError(err: unknown): string {
  if (!err || typeof err !== "object") {
    return "Unable to sign in right now. Please try again.";
  }
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  switch (code) {
    case "auth/popup-closed-by-user":
      return "Sign-in window was closed before completing Google authentication.";
    case "auth/popup-blocked":
      return "Your browser blocked the sign-in popup. Redirecting to Google sign-in instead.";
    case "auth/network-request-failed":
      return "Network error while contacting Google authentication. Check your internet connection.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized in Firebase Authentication settings.";
    case "auth/user-disabled":
      return "This account has been disabled. Contact µLearn SBC coordinators.";
    case "auth/too-many-requests":
      return "Too many sign-in attempts from your network. Please wait a moment and try again.";
    case "auth/account-exists-with-different-credential":
      return "An account already exists with this email using a different sign-in method.";
    default:
      return err instanceof Error && err.message
        ? err.message
        : "Authentication failed. Please try again.";
  }
}

export async function signInWithGoogleFlow(auth: Auth): Promise<User | null> {
  const provider = createGoogleProvider();
  try {
    const credential = await signInWithPopup(auth, provider);
    return credential.user;
  } catch (err) {
    const code = err && typeof err === "object" && "code" in err ? String((err as { code: unknown }).code) : "";
    if (
      code === "auth/popup-blocked" ||
      code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, provider);
      return null;
    }
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function checkGoogleRedirectResult(auth: Auth): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch (err) {
    throw new Error(mapFirebaseAuthError(err));
  }
}

export async function signOutFromFirebase(auth: Auth): Promise<void> {
  await firebaseSignOut(auth);
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === "string") return val;
  return new Date().toISOString();
}

export function mapFirestoreUserDoc(uid: string, data: Record<string, unknown>): AppUser {
  const email = String(data["email"] ?? "");
  const rawRole = data["role"];
  const role: UserRole =
    rawRole === "admin" ? "admin" : rawRole === "mentor" ? "mentor" : "user";
  return {
    id: uid,
    workosUserId: uid,
    email,
    normalizedEmail: String(data["normalizedEmail"] ?? normalizeEmail(email)),
    fullName: typeof data["displayName"] === "string" ? data["displayName"] : null,
    avatarUrl: typeof data["photoURL"] === "string" ? data["photoURL"] : null,
    role,
    onboardingCompleted: data["onboardingCompleted"] === true,
    accountStatus: data["accountStatus"] === "disabled" ? "disabled" : "active",
    createdAt: toIsoString(data["createdAt"]),
    updatedAt: toIsoString(data["updatedAt"]),
  };
}

/**
 * Atomically ensures `users/{uid}` exists.
 * - New users ALWAYS receive `role: "user"`.
 * - Existing users ALWAYS preserve their existing Firestore `role`.
 */
export async function ensureFirestoreUserDocument(
  db: Firestore,
  firebaseUser: User
): Promise<AppUser> {
  if (!firebaseUser.email) {
    throw new Error("A verified Google email address is required.");
  }

  const userRef = doc(db, "users", firebaseUser.uid);

  const appUser = await runTransaction(db, async (tx) => {
    const snap = await tx.get(userRef);
    if (snap.exists()) {
      const data = snap.data() as Record<string, unknown>;
      if (data["accountStatus"] === "disabled") {
        throw new Error("Your µMENT account has been disabled. Contact µLearn SBC coordinators.");
      }
      return mapFirestoreUserDoc(firebaseUser.uid, data);
    }

    const email = firebaseUser.email!;
    const payload = {
      uid: firebaseUser.uid,
      email,
      normalizedEmail: normalizeEmail(email),
      displayName: firebaseUser.displayName ?? null,
      photoURL: firebaseUser.photoURL ?? null,
      role: "user" as const,
      accountStatus: "active" as const,
      onboardingCompleted: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    tx.set(userRef, payload);

    return {
      id: firebaseUser.uid,
      workosUserId: firebaseUser.uid,
      email,
      normalizedEmail: normalizeEmail(email),
      fullName: firebaseUser.displayName ?? null,
      avatarUrl: firebaseUser.photoURL ?? null,
      role: "user" as const,
      onboardingCompleted: false,
      accountStatus: "active" as const,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  });

  return appUser;
}

/**
 * Narrowly scoped single-document listener for the signed-in user's own role and status.
 */
export function subscribeToOwnUserDocument(
  db: Firestore,
  uid: string,
  onUser: (user: AppUser | null) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const userRef = doc(db, "users", uid);
  return onSnapshot(
    userRef,
    (snap) => {
      if (!snap.exists()) {
        onUser(null);
        return;
      }
      onUser(mapFirestoreUserDoc(uid, snap.data() as Record<string, unknown>));
    },
    (err) => {
      onError(err);
    }
  );
}
