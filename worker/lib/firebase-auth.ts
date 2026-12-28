import { createRemoteJWKSet, jwtVerify } from "jose";
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from "./errors";
import type { Env } from "../types";
import type { UserRole } from "../../shared/types/domain";

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL(
    "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
  )
);

export interface VerifiedFirebaseCaller {
  uid: string;
  email: string;
  idToken: string;
  role: UserRole;
  accountStatus: "active" | "disabled";
}

export function extractBearerToken(request: Request): string {
  const header = request.headers.get("Authorization");
  if (!header) {
    throw new UnauthorizedError("AUTH_REQUIRED", "Missing Authorization header.");
  }
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new UnauthorizedError("AUTH_REQUIRED", "Invalid Bearer authorization token.");
  }
  return token.trim();
}

function readFirestoreString(
  fields: Record<string, Record<string, unknown>> | undefined,
  key: string
): string | null {
  const val = fields?.[key]?.["stringValue"];
  return typeof val === "string" ? val : null;
}

/**
 * Cryptographically verifies a Firebase ID Token via Google's public JWKS,
 * then queries `users/{uid}` in Cloud Firestore REST API using the caller's own
 * verified token so Firestore Security Rules remain the authoritative gate.
 */
export async function requireVerifiedFirebaseUser(
  request: Request,
  env: Env
): Promise<VerifiedFirebaseCaller> {
  const projectId = env.FIREBASE_PROJECT_ID?.trim();
  if (!projectId) {
    throw new ServiceUnavailableError(
      "AUTH_UNCONFIGURED",
      "FIREBASE_PROJECT_ID is not configured on the Worker."
    );
  }

  const idToken = extractBearerToken(request);

  let uid = "";
  let email = "";
  try {
    const { payload } = await jwtVerify(idToken, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
    });
    if (!payload.sub || typeof payload.sub !== "string") {
      throw new UnauthorizedError("INVALID_TOKEN", "Missing Firebase subject.");
    }
    uid = payload.sub;
    email = typeof payload.email === "string" ? payload.email : "";
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("SESSION_EXPIRED", "Your Firebase session has expired.");
  }

  // Retrieve current role & accountStatus from Firestore REST API using caller's ID token
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/users/${encodeURIComponent(uid)}`;
  const fsRes = await fetch(docUrl, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: "application/json",
    },
  });

  if (fsRes.status === 404) {
    throw new ForbiddenError("ACCOUNT_NOT_PROVISIONED", "User profile document not found.");
  }
  if (!fsRes.ok) {
    throw new ServiceUnavailableError(
      "FIRESTORE_UNAVAILABLE",
      "Unable to verify account status with Firestore."
    );
  }

  const fsDoc = (await fsRes.json()) as {
    fields?: Record<string, Record<string, unknown>>;
  };

  const rawRole = readFirestoreString(fsDoc.fields, "role");
  const role: UserRole =
    rawRole === "admin" ? "admin" : rawRole === "mentor" ? "mentor" : "user";
  const accountStatus =
    readFirestoreString(fsDoc.fields, "accountStatus") === "disabled" ? "disabled" : "active";

  if (accountStatus !== "active") {
    throw new ForbiddenError(
      "ACCOUNT_DISABLED",
      "Your account has been disabled. Contact µLearn SBC coordinators."
    );
  }

  return {
    uid,
    email,
    idToken,
    role,
    accountStatus,
  };
}

export async function readFirestoreDocumentWithCallerToken(
  projectId: string,
  collectionPath: string,
  docId: string,
  idToken: string
): Promise<Record<string, Record<string, unknown>> | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/${collectionPath}/${encodeURIComponent(docId)}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: "application/json",
    },
  });
  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    throw new ServiceUnavailableError(
      "FIRESTORE_UNAVAILABLE",
      "Unable to verify resource ownership in Firestore."
    );
  }
  const data = (await res.json()) as {
    fields?: Record<string, Record<string, unknown>>;
  };
  return data.fields ?? null;
}
