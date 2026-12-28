import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { ServiceUnavailableError } from "../worker/lib/errors";

let cachedApp: App | null = null;
let cachedAuth: Auth | null = null;
let cachedDb: Firestore | null = null;

export function isFirebaseAdminConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const projectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID)?.trim();
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = env.FIREBASE_PRIVATE_KEY?.trim();
  return Boolean(projectId && clientEmail && privateKey);
}

function formatPrivateKey(raw: string): string {
  // Handle escaped newlines from Vercel / .env strings and surrounding quotes
  const unquoted =
    (raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))
      ? raw.slice(1, -1)
      : raw;
  return unquoted.replace(/\\n/g, "\n");
}

function getOrInitAdminApp(env: NodeJS.ProcessEnv = process.env): App {
  if (cachedApp) return cachedApp;
  const existing = getApps();
  if (existing.length > 0 && existing[0]) {
    cachedApp = existing[0];
    return cachedApp;
  }

  const projectId = (env.FIREBASE_PROJECT_ID || env.VITE_FIREBASE_PROJECT_ID)?.trim();
  const clientEmail = env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKeyRaw = env.FIREBASE_PRIVATE_KEY?.trim();

  if (!projectId || !clientEmail || !privateKeyRaw) {
    const missing: string[] = [];
    if (!projectId) missing.push("FIREBASE_PROJECT_ID");
    if (!clientEmail) missing.push("FIREBASE_CLIENT_EMAIL");
    if (!privateKeyRaw) missing.push("FIREBASE_PRIVATE_KEY");
    throw new ServiceUnavailableError(
      "FIREBASE_ADMIN_UNCONFIGURED",
      `Server-side Firebase Admin is not configured. Missing: ${missing.join(", ")}.`
    );
  }

  try {
    cachedApp = initializeApp({
      credential: cert({
        projectId,
        clientEmail,
        privateKey: formatPrivateKey(privateKeyRaw),
      }),
      projectId,
    });
    return cachedApp;
  } catch {
    throw new ServiceUnavailableError(
      "FIREBASE_ADMIN_INVALID_CONFIG",
      "Firebase Admin credentials could not be initialized. Check FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY formatting."
    );
  }
}

export function getFirebaseAdminAuth(env: NodeJS.ProcessEnv = process.env): Auth {
  if (cachedAuth) return cachedAuth;
  cachedAuth = getAuth(getOrInitAdminApp(env));
  return cachedAuth;
}

export function getFirebaseAdminDb(env: NodeJS.ProcessEnv = process.env): Firestore {
  if (cachedDb) return cachedDb;
  cachedDb = getFirestore(getOrInitAdminApp(env));
  return cachedDb;
}
