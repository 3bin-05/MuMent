import { SignJWT } from "jose";
import { ensureDefaultChallengeRecord, getChallengeSchedule } from "@worker/lib/challenge";
import { BadRequestError, jsonResponse, NotFoundError } from "@worker/lib/errors";
import type { RequestContext } from "@worker/types";

export async function handleHealthCheck(ctx: RequestContext): Promise<Response> {
  let dbHealthy = false;
  try {
    await ctx.client.execute("SELECT 1;");
    dbHealthy = true;
  } catch {
    dbHealthy = false;
  }

  return jsonResponse(
    {
      status: dbHealthy ? "operational" : "degraded",
      services: {
        worker: "operational",
        database: dbHealthy ? "operational" : "unavailable",
        authProvider: ctx.env.WORKOS_CLIENT_ID || ctx.env.ENABLE_DEV_AUTH_BYPASS === "true"
          ? "configured"
          : "unconfigured",
        storage: ctx.env.R2_BUCKET || ctx.env.ENVIRONMENT === "development" || ctx.env.ENVIRONMENT === "test"
          ? "configured"
          : "unconfigured",
      },
      serverTimeIso: new Date(ctx.nowMs).toISOString(),
    },
    dbHealthy ? 200 : 503,
    ctx.requestId
  );
}

export async function handleGetChallenge(ctx: RequestContext): Promise<Response> {
  const challenge = await ensureDefaultChallengeRecord(ctx);
  const schedule = await getChallengeSchedule(ctx, challenge.id);
  return jsonResponse(
    {
      challenge,
      schedule,
      serverTimeMs: ctx.nowMs,
    },
    200,
    ctx.requestId
  );
}

/**
 * Issues a signed local test token ONLY when ENVIRONMENT is development/test
 * and ENABLE_DEV_AUTH_BYPASS=true. Strictly returns 404 in production.
 */
export async function handleDevToken(request: Request, ctx: RequestContext): Promise<Response> {
  const isDev =
    (ctx.env.ENVIRONMENT === "development" || ctx.env.ENVIRONMENT === "test") &&
    ctx.env.ENABLE_DEV_AUTH_BYPASS === "true" &&
    Boolean(ctx.env.DEV_JWT_SECRET);

  if (!isDev || !ctx.env.DEV_JWT_SECRET) {
    throw new NotFoundError("Endpoint unavailable.");
  }

  const body = (await request.json().catch(() => null)) as {
    sub?: string;
    email?: string;
    name?: string;
  } | null;

  if (!body?.sub || !body?.email) {
    throw new BadRequestError("sub and email are required for local dev token issuance.");
  }

  const secret = new TextEncoder().encode(ctx.env.DEV_JWT_SECRET);
  const token = await new SignJWT({
    email: body.email,
    email_verified: true,
    name: body.name ?? body.email.split("@")[0],
    sid: `dev_sess_${crypto.randomUUID()}`,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(body.sub)
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(secret);

  return jsonResponse({ accessToken: token }, 200, ctx.requestId);
}
