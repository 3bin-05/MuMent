import fs from "node:fs";
import { importPKCS8, SignJWT } from "jose";

export interface FirestoreRestTarget {
  projectId: string;
  baseUrl: string;
  accessToken: string;
}

interface ServiceAccountJson {
  project_id: string;
  client_email: string;
  private_key: string;
}

type FirestoreValue =
  | { nullValue: null }
  | { booleanValue: boolean }
  | { integerValue: string }
  | { doubleValue: number }
  | { timestampValue: string }
  | { stringValue: string }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export function toFirestoreValue(value: unknown): FirestoreValue {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (typeof value === "boolean") {
    return { booleanValue: value };
  }
  if (typeof value === "number") {
    if (Number.isInteger(value)) {
      return { integerValue: String(value) };
    }
    return { doubleValue: value };
  }
  if (typeof value === "string") {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(value)) {
      return { timestampValue: value };
    }
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map((item) => toFirestoreValue(item)) } };
  }
  if (typeof value === "object") {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(value) };
}

export function fromFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return null;
  if ("nullValue" in val) return null;
  if ("booleanValue" in val) return val.booleanValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return val.doubleValue;
  if ("timestampValue" in val) return val.timestampValue;
  if ("stringValue" in val) return val.stringValue;
  if ("arrayValue" in val) {
    return (val.arrayValue.values ?? []).map((item) => fromFirestoreValue(item));
  }
  if ("mapValue" in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function encodeDocumentFields(data: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(data)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function decodeDocumentFields(
  fields: Record<string, FirestoreValue> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fields ?? {})) {
    out[k] = fromFirestoreValue(v);
  }
  return out;
}

export async function resolveFirestoreRestTarget(): Promise<FirestoreRestTarget> {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  const envProjectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;

  if (emulatorHost) {
    const projectId = envProjectId || "demo-ument";
    const normalized = emulatorHost.startsWith("http") ? emulatorHost : `http://${emulatorHost}`;
    return {
      projectId,
      baseUrl: `${normalized}/v1/projects/${projectId}/databases/(default)/documents`,
      accessToken: "owner",
    };
  }

  const credentialsPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!credentialsPath || !fs.existsSync(credentialsPath)) {
    throw new Error(
      "Missing FIRESTORE_EMULATOR_HOST or valid GOOGLE_APPLICATION_CREDENTIALS service account JSON path."
    );
  }

  const raw = JSON.parse(fs.readFileSync(credentialsPath, "utf8")) as ServiceAccountJson;
  const projectId = envProjectId || raw.project_id;
  const privateKey = await importPKCS8(raw.private_key, "RS256");

  const now = Math.floor(Date.now() / 1000);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/datastore",
  })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(raw.client_email)
    .setSubject(raw.client_email)
    .setAudience("https://oauth2.googleapis.com/token")
    .setIssuedAt(now)
    .setExpirationTime(now + 3600)
    .sign(privateKey);

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Failed to exchange service account JWT (${tokenRes.status}).`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) {
    throw new Error("Google OAuth token response did not include access_token.");
  }

  return {
    projectId,
    baseUrl: `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`,
    accessToken: tokenJson.access_token,
  };
}

export async function upsertDocument(
  target: FirestoreRestTarget,
  docPath: string,
  data: Record<string, unknown>
): Promise<void> {
  const url = `${target.baseUrl}/${docPath}`;
  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${target.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      fields: encodeDocumentFields(data),
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Firestore PATCH ${docPath} failed (${res.status}): ${body}`);
  }
}

export async function listCollectionDocuments(
  target: FirestoreRestTarget,
  collectionPath: string
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const results: Array<{ id: string; data: Record<string, unknown> }> = [];
  let pageToken: string | undefined;

  do {
    const url = new URL(`${target.baseUrl}/${collectionPath}`);
    url.searchParams.set("pageSize", "300");
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }

    const res = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${target.accessToken}`,
      },
    });
    if (!res.ok) {
      if (res.status === 404) return [];
      const body = await res.text();
      throw new Error(`Firestore GET ${collectionPath} failed (${res.status}): ${body}`);
    }

    const payload = (await res.json()) as {
      documents?: Array<{ name: string; fields?: Record<string, FirestoreValue> }>;
      nextPageToken?: string;
    };

    for (const doc of payload.documents ?? []) {
      const id = doc.name.split("/").pop() ?? doc.name;
      results.push({ id, data: decodeDocumentFields(doc.fields) });
    }
    pageToken = payload.nextPageToken;
  } while (pageToken);

  return results;
}
