import { useQuery } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useAppAuth } from "@/providers/AuthProvider";
import type { ConsistencySummary } from "@shared/eligibility";
import type { ChallengeDaySchedule, ChallengeSummary } from "@shared/types/domain";

export interface StudentDashboardPayload {
  challenge: ChallengeSummary;
  enrollment: {
    id: string;
    eligibilityStatus: string;
    firstMissedDay: number | null;
  } | null;
  goal: {
    id: string;
    title: string;
    category: string;
    description: string;
    expectedOutcome: string;
    verificationStatus: "pending_review" | "approved" | "rejected";
    reviewerRemarks: string | null;
    version: number;
  } | null;
  consistency: ConsistencySummary;
  currentProgrammeDay: number;
  activeWindow: ChallengeDaySchedule | null;
  activeDaySubmission: {
    id: string;
    dayNumber: number;
    verificationStatus: "pending_review" | "verified" | "rejected";
    submittedAt: string;
  } | null;
  nextWindow: ChallengeDaySchedule | null;
  recentSubmissions: Array<{
    submission: {
      id: string;
      dayNumber: number;
      activityDescription: string;
      linkedinPostUrl: string;
      declaredHashtagsJson: string;
      verificationStatus: "pending_review" | "verified" | "rejected";
      reviewerRemarks: string | null;
      submittedAt: string;
    };
    tasks: Array<{ id: string; title: string; taskUrl: string | null }>;
  }>;
  notifications: Array<{
    id: string;
    type: string;
    title: string;
    message: string;
    isRead: boolean;
    createdAt: string;
  }>;
  announcements: Array<{
    id: string;
    title: string;
    body: string;
    priority: string;
    publishedAt: string | null;
  }>;
  serverTimeMs: number;
}

export function useStudentDashboard() {
  const { getAccessToken, isAuthenticated } = useAppAuth();
  return useQuery({
    queryKey: ["student", "dashboard"],
    queryFn: () =>
      apiFetch<StudentDashboardPayload>("/api/student/dashboard", {
        getToken: getAccessToken,
      }),
    enabled: isAuthenticated,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}
