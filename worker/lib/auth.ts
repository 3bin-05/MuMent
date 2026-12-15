import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { eq } from "drizzle-orm";
import { users } from "@shared/database/schema";
import { normalizeEmail } from "@shared/validation/schemas";
import { ForbiddenError, ServiceUnavailableError, UnauthorizedError } from "@worker/lib/errors";
import { withDbRetry } from "@worker/lib/db";
import type { AppUser } from "@shared/types/domain";
import type { Env, RequestContext } from "@worker/types";

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

function getWorkosJwks(clientId: string) {
  let cached = jwksCache.get(clientId);
  if (!cached) {
    cached = createRemoteJWKSet(new URL(`https://api.workos.com/sso/jwks/${clientId}`));
    jwksCache.set(clientId, cached);
  }
  return cached;
}

export interface VerifiedIdentity {
  sub: string;
  sid?: string;
  email?: string;
  emailVerified?: boolean;
  fullName?: string | null;
  avatarUrl?: string | null;
}

function isDevAuthBypassAllowed(env: Env): boolean {
  return (
    (env.ENVIRONMENT === "development" || env.ENVIRONMENT === "test") &&
    env.ENABLE_DEV_AUTH_BYPASS === "true" &&
    Boolean(env.DEV_JWT_SECRET)
  );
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

export async function verifyAccessToken(token: string, env: Env): Promise<VerifiedIdentity> {
  // Isolated local development/testing adapter ONLY (never active in production)
  if (isDevAuthBypassAllowed(env) && env.DEV_JWT_SECRET) {
    try {
      const secret = new TextEncoder().encode(env.DEV_JWT_SECRET);
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ["HS256"],
      });
      if (!payload.sub || typeof payload.sub !== "string") {
        throw new UnauthorizedError("INVALID_TOKEN", "Token subject is missing.");
      }
      return {
        sub: payload.sub,
        sid: typeof payload.sid === "string" ? payload.sid : undefined,
        email: typeof payload.email === "string" ? payload.email : undefined,
        emailVerified: payload.email_verified === true,
        fullName: typeof payload.name === "string" ? payload.name : null,
        avatarUrl: typeof payload.picture === "string" ? payload.picture : null,
      };
    } catch (err) {
      if (err instanceof UnauthorizedError) throw err;
      throw new UnauthorizedError("SESSION_EXPIRED", "Session expired or token invalid.");
    }
  }

  if (!env.WORKOS_CLIENT_ID) {
    throw new ServiceUnavailableError(
      "AUTH_PROVIDER_UNAVAILABLE",
      "Authentication service is not configured."
    );
  }

  try {
    const jwks = getWorkosJwks(env.WORKOS_CLIENT_ID);
    const expectedIssuer =
      env.WORKOS_ISSUER || `https://api.workos.com/user_management/${env.WORKOS_CLIENT_ID}`;

    const { payload } = await jwtVerify(token, jwks, {
      issuer: [expectedIssuer, `${expectedIssuer}/`],
    });

    return mapPayloadToIdentity(payload);
  } catch (err) {
    if (err instanceof UnauthorizedError) throw err;
    throw new UnauthorizedError("SESSION_EXPIRED", "Your session has expired. Please sign in again.");
  }
}

function mapPayloadToIdentity(payload: JWTPayload): VerifiedIdentity {
  if (!payload.sub || typeof payload.sub !== "string") {
    throw new UnauthorizedError("INVALID_TOKEN", "Invalid authentication subject.");
  }
  const firstName = typeof payload.first_name === "string" ? payload.first_name : "";
  const lastName = typeof payload.last_name === "string" ? payload.last_name : "";
  const combinedName = `${firstName} ${lastName}`.trim();
  const explicitName = typeof payload.name === "string" ? payload.name.trim() : "";

  return {
    sub: payload.sub,
    sid: typeof payload.sid === "string" ? payload.sid : undefined,
    email: typeof payload.email === "string" ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    fullName: explicitName || combinedName || null,
    avatarUrl:
      typeof payload.profile_picture_url === "string"
        ? payload.profile_picture_url
        : typeof payload.picture === "string"
          ? payload.picture
          : null,
  };
}

interface WorkOsUserApiResponse {
  id: string;
  email: string;
  email_verified: boolean;
  first_name?: string | null;
  last_name?: string | null;
  profile_picture_url?: string | null;
}

async function fetchWorkOsUserProfile(
  workosUserId: string,
  env: Env
): Promise<VerifiedIdentity> {
  if (!env.WORKOS_API_KEY) {
    throw new ServiceUnavailableError(
      "AUTH_PROVIDER_UNAVAILABLE",
      "Authentication provider API configuration is incomplete."
    );
  }

  const response = await fetch(
    `https://api.workos.com/user_management/users/${encodeURIComponent(workosUserId)}`,
    {
      headers: {
        Authorization: `Bearer ${env.WORKOS_API_KEY}`,
        Accept: "application/json",
      },
    }
  );

  if (!response.ok) {
    throw new ServiceUnavailableError(
      "AUTH_PROVIDER_UNAVAILABLE",
      "Unable to verify account profile with authentication provider."
    );
  }

  const data = (await response.json()) as WorkOsUserApiResponse;
  const fullName = `${data.first_name ?? ""} ${data.last_name ?? ""}`.trim() || null;
  return {
    sub: data.id,
    email: data.email,
    emailVerified: Boolean(data.email_verified),
    fullName,
    avatarUrl: data.profile_picture_url ?? null,
  };
}

function mapRowToAppUser(row: typeof users.$inferSelect): AppUser {
  return {
    id: row.id,
    workosUserId: row.workosUserId,
    email: row.email,
    normalizedEmail: row.normalizedEmail,
    fullName: row.fullName,
    avatarUrl: row.avatarUrl,
    role: row.role,
    onboardingCompleted: row.onboardingCompleted === 1,
    accountStatus: row.accountStatus,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/**
 * Resolves the authoritative user record from Turso by immutable `workos_user_id`.
 * - New users ALWAYS receive `role: "user"`.
 * - Existing users ALWAYS preserve their current Turso `role` (`"user"` or `"admin"`).
 * - Unverified emails are rejected and never merged into existing accounts.
 */
export async function resolveOrCreateUser(
  ctx: RequestContext,
  identity: VerifiedIdentity
): Promise<AppUser> {
  const existing = await withDbRetry(() =>
    ctx.db.select().from(users).where(eq(users.workosUserId, identity.sub)).limit(1)
  );

  const current = existing[0];
  if (current) {
    if (current.accountStatus !== "active") {
      throw new ForbiddenError(
        "ACCOUNT_DISABLED",
        "Your account has been disabled. Contact µLearn SBC coordinators."
      );
    }
    return mapRowToAppUser(current);
  }

  // First-time sign-in: obtain verified email & profile if not already in JWT claims.
  let profile = identity;
  if (!profile.email || profile.emailVerified !== true) {
    if (isDevAuthBypassAllowed(ctx.env)) {
      if (!profile.email || profile.emailVerified !== true) {
        throw new UnauthorizedError("EMAIL_NOT_VERIFIED", "Verified email address is required.");
      }
    } else {
      profile = await fetchWorkOsUserProfile(identity.sub, ctx.env);
    }
  }

  if (!profile.email || !profile.emailVerified) {
    throw new UnauthorizedError(
      "EMAIL_NOT_VERIFIED",
      "A verified Google/WorkOS email address is required to access µMENT."
    );
  }

  const normalizedEmail = normalizeEmail(profile.email);
  const newUserId = crypto.randomUUID();
  const nowIso = new Date(ctx.nowMs).toISOString();

  // Strictly assign role = "user" on creation. Never accept role from client input.
  // Concurrent first-time registration attempts resolve safely via UNIQUE constraints.
  await withDbRetry(() =>
    ctx.db
      .insert(users)
      .values({
        id: newUserId,
        workosUserId: identity.sub,
        email: profile.email!,
        normalizedEmail,
        role: "user",
        fullName: profile.fullName ?? null,
        avatarUrl: profile.avatarUrl ?? null,
        onboardingCompleted: 0,
        accountStatus: "active",
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .onConflictDoNothing()
  );

  const createdRows = await withDbRetry(() =>
    ctx.db.select().from(users).where(eq(users.workosUserId, identity.sub)).limit(1)
  );
  const created = createdRows[0];
  if (!created) {
    throw new UnauthorizedError(
      "ACCOUNT_CONFLICT",
      "Unable to link account. An existing account already uses this email with a different identity."
    );
  }

  if (created.accountStatus !== "active") {
    throw new ForbiddenError(
      "ACCOUNT_DISABLED",
      "Your account has been disabled. Contact µLearn SBC coordinators."
    );
  }

  return mapRowToAppUser(created);
}

export async function requireAuthenticatedUser(
  request: Request,
  ctx: RequestContext
): Promise<AppUser> {
  const token = extractBearerToken(request);
  const identity = await verifyAccessToken(token, ctx.env);
  return resolveOrCreateUser(ctx, identity);
}

export async function requireAdmin(request: Request, ctx: RequestContext): Promise<AppUser> {
  const user = await requireAuthenticatedUser(request, ctx);
  if (user.role !== "admin") {
    throw new ForbiddenError("ADMIN_REQUIRED", "Administrator access is required.");
  }
  return user;
}
