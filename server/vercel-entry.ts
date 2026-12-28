import type { IncomingMessage, ServerResponse } from "node:http";
import { handleApiRequest } from "../worker/index";
import { errorResponse, jsonResponse } from "../worker/lib/errors";
import { logOperation } from "../worker/lib/logger";
import type { Env } from "../worker/types";
import { isBackblazeConfigured } from "./backblaze";
import { isFirebaseAdminConfigured } from "./firebase-admin";
import {
  handleStorageCompleteUpload,
  handleStorageDeleteFile,
  handleStorageDownloadUrl,
  handleStorageUploadUrl,
} from "./storage-handlers";
import { handleSyncGoalMentor } from "./goal-handlers";
import { handleCreateSubmission, handleUpdateSubmission } from "./submission-handlers";
import {
  handleMentorDetail,
  handleMentorQueue,
  handleMentorSummary,
  handleReviewGoal,
  handleReviewSubmission,
} from "./review-handlers";
import {
  handleAdminAllocateMentors,
  handleAdminDemoteMentor,
  handleAdminListMentors,
  handleAdminMentorStudents,
  handleAdminPromoteMentor,
  handleAdminSearchMentorCandidates,
  handleAdminUpdateMentor,
  handleAutoAssignMentor,
} from "./mentor-admin-handlers";

async function readNodeRequestBody(req: IncomingMessage): Promise<Buffer | undefined> {
  const method = (req.method ?? "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return undefined;

  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return chunks.length > 0 ? Buffer.concat(chunks) : undefined;
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const host = req.headers.host || "localhost";
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0]?.trim() || "https";
  const parsedUrl = new URL(req.url || "/api/health", `${proto}://${host}`);

  const rewrittenPath = parsedUrl.searchParams.get("__path");
  if (rewrittenPath !== null) {
    parsedUrl.pathname = `/api/${rewrittenPath.replace(/^\/+/, "")}`;
    parsedUrl.searchParams.delete("__path");
  }

  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) {
      for (const v of value) headers.append(key, v);
    } else {
      headers.set(key, value);
    }
  }

  const bodyBuffer = await readNodeRequestBody(req);
  const webRequest = new Request(parsedUrl.toString(), {
    method: req.method || "GET",
    headers,
    body: bodyBuffer ? new Uint8Array(bodyBuffer) : undefined,
  });

  const path = parsedUrl.pathname;
  const method = (req.method || "GET").toUpperCase();
  let webResponse: Response;

  // Handle trusted Node.js serverless routes (Backblaze B2, submissions, mentor reviews, admin mentor management)
  const isNodeRoute =
    path.startsWith("/api/storage/") ||
    path.startsWith("/api/submissions/") ||
    path.startsWith("/api/goals/") ||
    path.startsWith("/api/reviews/") ||
    path.startsWith("/api/mentor/") ||
    path.startsWith("/api/admin/mentors") ||
    path === "/api/onboarding/assign-mentor";

  if (isNodeRoute) {
    const startMs = Date.now();
    const requestId = crypto.randomUUID();
    let operation = "node_unknown";

    try {
      if (path === "/api/storage/upload-url" && method === "POST") {
        operation = "storage_upload_url";
        webResponse = await handleStorageUploadUrl(webRequest, requestId, process.env);
      } else if (path === "/api/storage/complete-upload" && method === "POST") {
        operation = "storage_complete_upload";
        webResponse = await handleStorageCompleteUpload(webRequest, requestId, process.env);
      } else if (path === "/api/storage/download-url" && method === "POST") {
        operation = "storage_download_url";
        webResponse = await handleStorageDownloadUrl(webRequest, requestId, process.env);
      } else if (path === "/api/storage/delete-file" && method === "POST") {
        operation = "storage_delete_file";
        webResponse = await handleStorageDeleteFile(webRequest, requestId, undefined, process.env);
      } else if (path.startsWith("/api/storage/") && method === "DELETE") {
        operation = "storage_delete_file";
        const fileId = decodeURIComponent(path.slice("/api/storage/".length));
        webResponse = await handleStorageDeleteFile(webRequest, requestId, fileId, process.env);
      } else if (path === "/api/submissions/create" && method === "POST") {
        operation = "submission_create";
        webResponse = await handleCreateSubmission(webRequest, requestId, process.env);
      } else if (path === "/api/submissions/update" && method === "POST") {
        operation = "submission_update";
        webResponse = await handleUpdateSubmission(webRequest, requestId, process.env);
      } else if (path === "/api/goals/sync-mentor" && method === "POST") {
        operation = "goal_sync_mentor";
        webResponse = await handleSyncGoalMentor(webRequest, requestId, process.env);
      } else if (path === "/api/reviews/submission" && method === "POST") {
        operation = "review_submission";
        webResponse = await handleReviewSubmission(webRequest, requestId, process.env);
      } else if (path === "/api/reviews/goal" && method === "POST") {
        operation = "review_goal";
        webResponse = await handleReviewGoal(webRequest, requestId, process.env);
      } else if (path === "/api/mentor/summary" && method === "GET") {
        operation = "mentor_summary";
        webResponse = await handleMentorSummary(webRequest, requestId, process.env);
      } else if (path === "/api/mentor/queue" && method === "GET") {
        operation = "mentor_queue";
        webResponse = await handleMentorQueue(webRequest, requestId, process.env);
      } else if (path === "/api/mentor/detail" && method === "GET") {
        operation = "mentor_detail";
        webResponse = await handleMentorDetail(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors" && method === "GET") {
        operation = "admin_mentors_list";
        webResponse = await handleAdminListMentors(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/candidates" && method === "GET") {
        operation = "admin_mentors_candidates";
        webResponse = await handleAdminSearchMentorCandidates(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/students" && method === "GET") {
        operation = "admin_mentor_students";
        webResponse = await handleAdminMentorStudents(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/promote" && method === "POST") {
        operation = "admin_mentor_promote";
        webResponse = await handleAdminPromoteMentor(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/update" && method === "POST") {
        operation = "admin_mentor_update";
        webResponse = await handleAdminUpdateMentor(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/demote" && method === "POST") {
        operation = "admin_mentor_demote";
        webResponse = await handleAdminDemoteMentor(webRequest, requestId, process.env);
      } else if (path === "/api/admin/mentors/allocate" && method === "POST") {
        operation = "admin_mentor_allocate";
        webResponse = await handleAdminAllocateMentors(webRequest, requestId, process.env);
      } else if (path === "/api/onboarding/assign-mentor" && method === "POST") {
        operation = "onboarding_assign_mentor";
        webResponse = await handleAutoAssignMentor(webRequest, requestId, process.env);
      } else {
        webResponse = jsonResponse(
          { error: { code: "NOT_FOUND", message: "Endpoint not found." } },
          404,
          requestId
        );
      }
    } catch (err) {
      webResponse = errorResponse(err, requestId);
    } finally {
      if ((process.env.ENVIRONMENT || process.env.VERCEL_ENV) !== "test") {
        logOperation({
          request_id: requestId,
          endpoint: path,
          method,
          status: webResponse!.status,
          duration_ms: Date.now() - startMs,
          operation,
        });
      }
    }
  } else {
    const env: Env = {
      FIREBASE_PROJECT_ID: process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID,
      CLOUDINARY_CLOUD_NAME:
        process.env.CLOUDINARY_CLOUD_NAME || process.env.VITE_CLOUDINARY_CLOUD_NAME,
      CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
      CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
      CLOUDINARY_UPLOAD_PRESET: process.env.CLOUDINARY_UPLOAD_PRESET,
      ENVIRONMENT: process.env.ENVIRONMENT || process.env.VERCEL_ENV || "production",
      APP_ORIGIN: process.env.APP_ORIGIN || process.env.VITE_APP_ORIGIN,
    };

    webResponse = await handleApiRequest(webRequest, env);

    // Enrich /api/health with non-secret Backblaze B2 & Firebase Admin status
    if (path === "/api/health" && method === "GET" && webResponse.ok) {
      try {
        const body = (await webResponse.json()) as {
          status: string;
          services: Record<string, string>;
          serverTimeIso: string;
        };
        body.services.firebaseAdmin = isFirebaseAdminConfigured(process.env)
          ? "configured"
          : "unconfigured";
        body.services.backblazeB2 = isBackblazeConfigured(process.env)
          ? "configured"
          : "unconfigured";
        webResponse = jsonResponse(body, 200);
      } catch {
        // Keep original response if JSON parse fails
      }
    }
  }

  res.statusCode = webResponse.status;
  webResponse.headers.forEach((value, key) => {
    res.setHeader(key, value);
  });

  const responseBytes = Buffer.from(await webResponse.arrayBuffer());
  res.end(responseBytes);
}
