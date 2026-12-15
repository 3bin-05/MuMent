import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getFirebasePublicConfig, shouldUseFirebaseEmulators } from "@/lib/firebase/config";

let cachedApp: FirebaseApp | null = null;

export function getFirebaseApp(): FirebaseApp | null {
  if (cachedApp) return cachedApp;
  if (getApps().length > 0) {
    cachedApp = getApp();
    return cachedApp;
  }

  const config = getFirebasePublicConfig();
  if (!config) {
    if (shouldUseFirebaseEmulators()) {
      cachedApp = initializeApp({
        apiKey: "demo-emulator-api-key",
        authDomain: "localhost",
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "ument-dev-emulator",
        appId: "1:000000000000:web:emulator",
      });
      return cachedApp;
    }
    return null;
  }

  cachedApp = initializeApp(config);
  return cachedApp;
}
