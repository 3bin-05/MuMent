export interface FirebasePublicConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
  measurementId?: string;
}

export function getFirebasePublicConfig(): FirebasePublicConfig | null {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY?.trim() || "";
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || "";
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || "";
  const appId = import.meta.env.VITE_FIREBASE_APP_ID?.trim() || "";

  if (!apiKey || !authDomain || !projectId || !appId) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || undefined,
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || undefined,
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim() || undefined,
  };
}

export function isFirebaseConfigured(): boolean {
  return getFirebasePublicConfig() !== null;
}

export function shouldUseFirebaseEmulators(): boolean {
  return Boolean(
    import.meta.env.DEV &&
      !import.meta.env.PROD &&
      import.meta.env.VITE_USE_FIREBASE_EMULATOR === "true"
  );
}
