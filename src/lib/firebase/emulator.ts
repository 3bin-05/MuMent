import { getFirebaseAuth } from "@/lib/firebase/auth";
import { getFirestoreDb } from "@/lib/firebase/firestore";
import { shouldUseFirebaseEmulators } from "@/lib/firebase/config";

/**
 * Ensures Firebase Auth and Firestore singletons initialize emulator connections once in dev.
 * Never activates in production builds.
 */
export function ensureFirebaseInitialized(): {
  configured: boolean;
  emulatorActive: boolean;
} {
  const auth = getFirebaseAuth();
  const db = getFirestoreDb();
  return {
    configured: Boolean(auth && db),
    emulatorActive: shouldUseFirebaseEmulators(),
  };
}
