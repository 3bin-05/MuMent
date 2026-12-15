import { createDbConnection, ensureForeignKeysEnabled } from "@worker/lib/db";
import { errorResponse, NotFoundError } from "@worker/lib/errors";
import { logOperation } from "@worker/lib/logger";
import {
  handleAdminAnnouncements,
  handleAdminAuditLogs,
  handleAdminConsistency,
  handleAdminCreateIncident,
  handleAdminEligibility,
  handleAdminExport,
  handleAdminGetSettings,
  handleAdminGoalDecision,
  handleAdminGoalDetail,
  handleAdminGoalsQueue,
  handleAdminOverview,
  handleAdminParticipantDetail,
  handleAdminParticipants,
  handleAdminPatchSettings,
  handleAdminReports,
  handleAdminSubmissionDecision,
  handleAdminSubmissionDetail,
  handleAdminSubmissionsQueue,
} from "@worker/routes/admin";
import {
  handleAuthorizeEvidenceUpload,
  handleCompleteEvidenceUpload,
  handleDeleteEvidenceFile,
  handleGetEvidenceFile,
  handleUploadEvidenceBinary,
} from "@worker/routes/evidence";
import { handleCreateGoal, handleGetGoals, handleUpdateGoal } from "@worker/routes/goals";
import { handleGetMe, handlePatchMe, handleRegisterOnboarding } from "@worker/routes/me";
import { handleGetNotifications, handleMarkNotificationRead } from "@worker/routes/notifications";
import { handleDevToken, handleGetChallenge, handleHealthCheck } from "@worker/routes/public";
import {
  handleCreateSubmission,
  handleGetSubmissionDetail,
  handleListSubmissions,
  handleStudentDashboard,
  handleUpdateSubmission,
} from "@worker/routes/submissions";
import type { Client } from "@libsql/client/web";
import type { AppDb, Env, RequestContext } from "@worker/types";

export interface TestDbOverride {
  client: Client;
  db: AppDb;
  nowMs?: number;
}

/**
 * Core API request dispatcher. Exported cleanly so integration tests can invoke it
 * directly against an isolated libSQL test database without bypassing authorization or business logic.
 */
export async function handleApiRequest(
  request: Request,
  env: Env,
  override?: TestDbOverride
): Promise<Response> {
  const startMs = Date.now();
  const requestId = crypto.randomUUID();
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  let status = 500;
  let operation = "unhandled";

  try {
    const conn = override ?? createDbConnection(env);
    await ensureForeignKeysEnabled(conn.client);

    const ctx: RequestContext = {
      requestId,
      env,
      client: conn.client,
      db: conn.db,
      nowMs: override?.nowMs ?? Date.now(),
    };

    let response: Response;

    if (path === "/api/health" && method === "GET") {
      operation = "health_check";
      response = await handleHealthCheck(ctx);
    } else if (path === "/api/challenge" && method === "GET") {
      operation = "get_challenge";
      response = await handleGetChallenge(ctx);
    } else if (path === "/api/dev-token" && method === "POST") {
      operation = "dev_token";
      response = await handleDevToken(request, ctx);
    } else if (path === "/api/me" && method === "GET") {
      operation = "get_me";
      response = await handleGetMe(request, ctx);
    } else if (path === "/api/me" && method === "PATCH") {
      operation = "patch_me";
      response = await handlePatchMe(request, ctx);
    } else if (path === "/api/register" && method === "POST") {
      operation = "register_onboarding";
      response = await handleRegisterOnboarding(request, ctx);
    } else if (path === "/api/student/dashboard" && method === "GET") {
      operation = "student_dashboard";
      response = await handleStudentDashboard(request, ctx);
    } else if (path === "/api/goals" && method === "GET") {
      operation = "get_goals";
      response = await handleGetGoals(request, ctx);
    } else if (path === "/api/goals" && method === "POST") {
      operation = "create_goal";
      response = await handleCreateGoal(request, ctx);
    } else if (path.startsWith("/api/goals/") && method === "PATCH") {
      operation = "update_goal";
      const goalId = decodeURIComponent(path.slice("/api/goals/".length));
      response = await handleUpdateGoal(request, ctx, goalId);
    } else if (path === "/api/submissions" && method === "GET") {
      operation = "list_submissions";
      response = await handleListSubmissions(request, ctx);
    } else if (path === "/api/submissions" && method === "POST") {
      operation = "create_submission";
      response = await handleCreateSubmission(request, ctx);
    } else if (path.startsWith("/api/submissions/") && method === "GET") {
      operation = "get_submission_detail";
      const id = decodeURIComponent(path.slice("/api/submissions/".length));
      response = await handleGetSubmissionDetail(request, ctx, id);
    } else if (path.startsWith("/api/submissions/") && method === "PATCH") {
      operation = "update_submission";
      const id = decodeURIComponent(path.slice("/api/submissions/".length));
      response = await handleUpdateSubmission(request, ctx, id);
    } else if (path === "/api/notifications" && method === "GET") {
      operation = "get_notifications";
      response = await handleGetNotifications(request, ctx);
    } else if (path.startsWith("/api/notifications/") && method === "PATCH") {
      operation = "mark_notification_read";
      const id = decodeURIComponent(path.slice("/api/notifications/".length));
      response = await handleMarkNotificationRead(request, ctx, id);
    } else if (path === "/api/evidence/authorize" && method === "POST") {
      operation = "evidence_authorize";
      response = await handleAuthorizeEvidenceUpload(request, ctx);
    } else if (path.startsWith("/api/evidence/upload/") && method === "PUT") {
      operation = "evidence_upload";
      const id = decodeURIComponent(path.slice("/api/evidence/upload/".length));
      response = await handleUploadEvidenceBinary(request, ctx, id);
    } else if (path === "/api/evidence/complete" && method === "POST") {
      operation = "evidence_complete";
      response = await handleCompleteEvidenceUpload(request, ctx);
    } else if (path.startsWith("/api/evidence/") && method === "GET") {
      operation = "evidence_get";
      const id = decodeURIComponent(path.slice("/api/evidence/".length));
      response = await handleGetEvidenceFile(request, ctx, id);
    } else if (path.startsWith("/api/evidence/") && method === "DELETE") {
      operation = "evidence_delete";
      const id = decodeURIComponent(path.slice("/api/evidence/".length));
      response = await handleDeleteEvidenceFile(request, ctx, id);
    } else if (path === "/api/admin/overview" && method === "GET") {
      operation = "admin_overview";
      response = await handleAdminOverview(request, ctx);
    } else if (path === "/api/admin/participants" && method === "GET") {
      operation = "admin_participants";
      response = await handleAdminParticipants(request, ctx);
    } else if (path.startsWith("/api/admin/participants/") && method === "GET") {
      operation = "admin_participant_detail";
      const id = decodeURIComponent(path.slice("/api/admin/participants/".length));
      response = await handleAdminParticipantDetail(request, ctx, id);
    } else if (path === "/api/admin/goals" && method === "GET") {
      operation = "admin_goals_queue";
      response = await handleAdminGoalsQueue(request, ctx);
    } else if (path.startsWith("/api/admin/goals/") && method === "GET") {
      operation = "admin_goal_detail";
      const id = decodeURIComponent(path.slice("/api/admin/goals/".length));
      response = await handleAdminGoalDetail(request, ctx, id);
    } else if (path.startsWith("/api/admin/goals/") && method === "PATCH") {
      operation = "admin_goal_decision";
      const id = decodeURIComponent(path.slice("/api/admin/goals/".length));
      response = await handleAdminGoalDecision(request, ctx, id);
    } else if (path === "/api/admin/submissions" && method === "GET") {
      operation = "admin_submissions_queue";
      response = await handleAdminSubmissionsQueue(request, ctx);
    } else if (path.startsWith("/api/admin/submissions/") && method === "GET") {
      operation = "admin_submission_detail";
      const id = decodeURIComponent(path.slice("/api/admin/submissions/".length));
      response = await handleAdminSubmissionDetail(request, ctx, id);
    } else if (path.startsWith("/api/admin/submissions/") && method === "PATCH") {
      operation = "admin_submission_decision";
      const id = decodeURIComponent(path.slice("/api/admin/submissions/".length));
      response = await handleAdminSubmissionDecision(request, ctx, id);
    } else if (path === "/api/admin/consistency" && method === "GET") {
      operation = "admin_consistency";
      response = await handleAdminConsistency(request, ctx);
    } else if (path === "/api/admin/eligibility" && method === "GET") {
      operation = "admin_eligibility";
      response = await handleAdminEligibility(request, ctx);
    } else if (path === "/api/admin/reports" && method === "GET") {
      operation = "admin_reports";
      response = await handleAdminReports(request, ctx);
    } else if (path === "/api/admin/export" && method === "GET") {
      operation = "admin_export";
      response = await handleAdminExport(request, ctx);
    } else if (path === "/api/admin/settings" && method === "GET") {
      operation = "admin_get_settings";
      response = await handleAdminGetSettings(request, ctx);
    } else if (path === "/api/admin/settings" && method === "PATCH") {
      operation = "admin_patch_settings";
      response = await handleAdminPatchSettings(request, ctx);
    } else if (path === "/api/admin/incidents" && method === "POST") {
      operation = "admin_create_incident";
      response = await handleAdminCreateIncident(request, ctx);
    } else if (path === "/api/admin/audit" && method === "GET") {
      operation = "admin_audit";
      response = await handleAdminAuditLogs(request, ctx);
    } else if (path === "/api/admin/announcements" && (method === "GET" || method === "POST")) {
      operation = "admin_announcements";
      response = await handleAdminAnnouncements(request, ctx);
    } else {
      operation = "api_not_found";
      throw new NotFoundError("API endpoint not found.");
    }

    status = response.status;
    return response;
  } catch (err) {
    const errRes = errorResponse(err, requestId);
    status = errRes.status;
    return errRes;
  } finally {
    if (env.ENVIRONMENT !== "test") {
      logOperation({
        request_id: requestId,
        endpoint: path,
        method,
        status,
        duration_ms: Date.now() - startMs,
        operation,
      });
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // Fail closed for all /api/* routes — never fall back to static HTML
    if (url.pathname.startsWith("/api/") || url.pathname === "/api") {
      return handleApiRequest(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Not Found", { status: 404 });
  },
};
