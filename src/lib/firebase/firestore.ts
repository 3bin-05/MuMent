import {
  connectFirestoreEmulator,
  getFirestore,
  type Firestore,
} from "firebase/firestore";
import { getFirebaseApp } from "@/lib/firebase/app";
import { shouldUseFirebaseEmulators } from "@/lib/firebase/config";

let cachedDb: Firestore | null = null;
let emulatorConnected = false;

export function getFirestoreDb(): Firestore | null {
  if (cachedDb) return cachedDb;
  const app = getFirebaseApp();
  if (!app) return null;

  const db = getFirestore(app);
  if (shouldUseFirebaseEmulators() && !emulatorConnected) {
    const host = import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_HOST?.trim() || "127.0.0.1";
    const port = Number(import.meta.env.VITE_FIREBASE_FIRESTORE_EMULATOR_PORT || "8080");
    connectFirestoreEmulator(db, host, port);
    emulatorConnected = true;
  }

  cachedDb = db;
  return cachedDb;
}
