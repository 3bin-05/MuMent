import {
  browserLocalPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from "firebase/auth";
import { getFirebaseApp } from "@/lib/firebase/app";
import { shouldUseFirebaseEmulators } from "@/lib/firebase/config";

let cachedAuth: Auth | null = null;
let emulatorConnected = false;

export function getFirebaseAuth(): Auth | null {
  if (cachedAuth) return cachedAuth;
  const app = getFirebaseApp();
  if (!app) return null;

  const auth = getAuth(app);
  void setPersistence(auth, browserLocalPersistence).catch(() => {
    // Fallback to default persistence if storage restricted
  });

  if (shouldUseFirebaseEmulators() && !emulatorConnected) {
    const host = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_HOST?.trim() || "http://127.0.0.1:9099";
    connectAuthEmulator(auth, host, { disableWarnings: true });
    emulatorConnected = true;
  }

  cachedAuth = auth;
  return cachedAuth;
}

export function createGoogleProvider(): GoogleAuthProvider {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    prompt: "select_account",
  });
  return provider;
}
