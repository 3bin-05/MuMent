import { jsonResponse } from "@worker/lib/errors";
import type { RequestContext } from "@worker/types";

export async function handleHealthCheck(ctx: RequestContext): Promise<Response> {
  const firebaseConfigured = Boolean(ctx.env.FIREBASE_PROJECT_ID?.trim());
  const cloudinaryConfigured = Boolean(
    ctx.env.CLOUDINARY_CLOUD_NAME?.trim() &&
      ctx.env.CLOUDINARY_API_KEY?.trim() &&
      ctx.env.CLOUDINARY_API_SECRET?.trim()
  );

  return jsonResponse(
    {
      status: firebaseConfigured ? "operational" : "degraded",
      services: {
        worker: "operational",
        firebaseProject: firebaseConfigured ? "configured" : "unconfigured",
        cloudinarySigning: cloudinaryConfigured ? "configured" : "unconfigured",
      },
      serverTimeIso: new Date(ctx.nowMs).toISOString(),
    },
    200,
    ctx.requestId
  );
}
