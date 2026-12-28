import { Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import {
  AuthRouteWatcher,
  OfflineBanner,
  RequireAdminRole,
  RequireAuth,
  RequireMentorRole,
  RequireStudentOnboarded,
} from "@/components/shared/RouteGuards";
import { AppAuthProvider } from "@/providers/AuthProvider";
import { createAppQueryClient } from "@/lib/queryClient";
import { lazyWithRetry } from "@/lib/lazyWithRetry";
import { HomePage } from "@/pages/public/HomePage";

// Lazy-loaded secondary public, auth, and authenticated portal bundles
const PublicLayout = lazyWithRetry(() =>
  import("@/layouts/PublicLayout").then((m) => ({ default: m.PublicLayout }))
);
const AuderePage = lazyWithRetry(() =>
  import("@/pages/public/AuderePage").then((m) => ({ default: m.AuderePage }))
);
const AboutPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.AboutPage }))
);
const HowItWorksPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.HowItWorksPage }))
);
const RulesPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.RulesPage }))
);
const FaqPage = lazyWithRetry(() =>
  import("@/pages/public/FaqPage").then((m) => ({ default: m.FaqPage }))
);
const PrivacyPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.TermsPage }))
);
const ContactPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.ContactPage }))
);
const StatusPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.StatusPage }))
);
const NotFoundPage = lazyWithRetry(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.NotFoundPage }))
);
const AuthEntryPage = lazyWithRetry(() =>
  import("@/pages/authentication/AuthEntryPage").then((m) => ({ default: m.AuthEntryPage }))
);
const OnboardingPage = lazyWithRetry(() =>
  import("@/pages/student/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const StudentLayout = lazyWithRetry(() =>
  import("@/layouts/StudentLayout").then((m) => ({ default: m.StudentLayout }))
);
const StudentDashboardPage = lazyWithRetry(() =>
  import("@/pages/student/StudentDashboardPage").then((m) => ({ default: m.StudentDashboardPage }))
);
const PersonalGoalPage = lazyWithRetry(() =>
  import("@/pages/student/PersonalGoalPage").then((m) => ({ default: m.PersonalGoalPage }))
);
const DailySubmitPage = lazyWithRetry(() =>
  import("@/pages/student/DailySubmitPage").then((m) => ({ default: m.DailySubmitPage }))
);
const CalendarPage = lazyWithRetry(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({ default: m.CalendarPage }))
);
const SubmissionsHistoryPage = lazyWithRetry(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({
    default: m.SubmissionsHistoryPage,
  }))
);
const SubmissionDetailPage = lazyWithRetry(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({
    default: m.SubmissionDetailPage,
  }))
);
const ProfilePage = lazyWithRetry(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({ default: m.ProfilePage }))
);
const ProfileEditPage = lazyWithRetry(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.ProfileEditPage }))
);
const NotificationsPage = lazyWithRetry(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.NotificationsPage }))
);
const ResultPage = lazyWithRetry(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.ResultPage }))
);
const SettingsPage = lazyWithRetry(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.SettingsPage }))
);

const MentorLayout = lazyWithRetry(() =>
  import("@/layouts/MentorLayout").then((m) => ({ default: m.MentorLayout }))
);
const MentorWorkspacePage = lazyWithRetry(() =>
  import("@/pages/mentor/MentorWorkspacePage").then((m) => ({ default: m.MentorWorkspacePage }))
);

const AdminLayout = lazyWithRetry(() =>
  import("@/layouts/AdminLayout").then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboardPage = lazyWithRetry(() =>
  import("@/pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminMentorsPage = lazyWithRetry(() =>
  import("@/pages/admin/MentorsPage").then((m) => ({ default: m.AdminMentorsPage }))
);
const AdminParticipantsPage = lazyWithRetry(() =>
  import("@/pages/admin/ParticipantsPages").then((m) => ({ default: m.AdminParticipantsPage }))
);
const AdminParticipantDetailPage = lazyWithRetry(() =>
  import("@/pages/admin/ParticipantsPages").then((m) => ({
    default: m.AdminParticipantDetailPage,
  }))
);
const AdminGoalsQueuePage = lazyWithRetry(() =>
  import("@/pages/admin/GoalReviewPages").then((m) => ({ default: m.AdminGoalsQueuePage }))
);
const AdminGoalDetailPage = lazyWithRetry(() =>
  import("@/pages/admin/GoalReviewPages").then((m) => ({ default: m.AdminGoalDetailPage }))
);
const AdminSubmissionsQueuePage = lazyWithRetry(() =>
  import("@/pages/admin/SubmissionReviewPages").then((m) => ({
    default: m.AdminSubmissionsQueuePage,
  }))
);
const AdminSubmissionDetailPage = lazyWithRetry(() =>
  import("@/pages/admin/SubmissionReviewPages").then((m) => ({
    default: m.AdminSubmissionDetailPage,
  }))
);
const AdminConsistencyPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminConsistencyPage }))
);
const AdminEligibilityPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminEligibilityPage }))
);
const AdminReportsPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminReportsPage }))
);
const AdminExportsPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminExportsPage }))
);
const AdminAnnouncementsPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminAnnouncementsPage }))
);
const AdminAuditLogsPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminSettingsPage = lazyWithRetry(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminSettingsPage }))
);

const queryClient = createAppQueryClient();

function RouteFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center text-sm text-[#625B70]">
      Loading µMENT workspace...
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AppAuthProvider>
          <BrowserRouter>
            <AuthRouteWatcher />
            <OfflineBanner />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Redesigned Home, AUDERE ’26, FAQ & Sign In Pages */}
                <Route path="/" element={<HomePage />} />
                <Route path="/audere" element={<AuderePage />} />
                <Route path="/faq" element={<FaqPage />} />
                <Route path="/login" element={<AuthEntryPage mode="login" />} />

                {/* Public Routes */}
                <Route element={<PublicLayout />}>
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/rules" element={<RulesPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/status" element={<StatusPage />} />
                  <Route path="*" element={<NotFoundPage />} />
                </Route>

                {/* Registration & Authentication */}
                <Route path="/register" element={<AuthEntryPage mode="register" />} />
                <Route element={<RequireAuth />}>
                  <Route path="/onboarding" element={<OnboardingPage />} />
                </Route>

                {/* Authenticated Student Portal */}
                <Route element={<RequireStudentOnboarded />}>
                  <Route element={<StudentLayout />}>
                    <Route path="/student/dashboard" element={<StudentDashboardPage />} />
                    <Route path="/student/goal" element={<PersonalGoalPage />} />
                    <Route path="/student/submit" element={<DailySubmitPage />} />
                    <Route path="/student/calendar" element={<CalendarPage />} />
                    <Route path="/student/submissions" element={<SubmissionsHistoryPage />} />
                    <Route path="/student/submissions/:id" element={<SubmissionDetailPage />} />
                    <Route path="/student/profile" element={<ProfilePage />} />
                    <Route path="/student/profile/edit" element={<ProfileEditPage />} />
                    <Route path="/student/notifications" element={<NotificationsPage />} />
                    <Route path="/student/result" element={<ResultPage />} />
                    <Route path="/student/settings" element={<SettingsPage />} />
                  </Route>
                </Route>

                {/* Authenticated Mentor Portal */}
                <Route element={<RequireMentorRole />}>
                  <Route element={<MentorLayout />}>
                    <Route path="/mentor" element={<MentorWorkspacePage mode="pending" />} />
                    <Route path="/mentor/waiting" element={<MentorWorkspacePage mode="pending" />} />
                    <Route path="/mentor/approved" element={<MentorWorkspacePage mode="approved" />} />
                    <Route path="/mentor/rejected" element={<MentorWorkspacePage mode="rejected" />} />
                  </Route>
                </Route>

                {/* Authenticated Administrator Portal */}
                <Route element={<RequireAdminRole />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                    <Route path="/admin/participants" element={<AdminParticipantsPage />} />
                    <Route path="/admin/mentors" element={<AdminMentorsPage />} />
                    <Route path="/admin/participants/:id" element={<AdminParticipantDetailPage />} />
                    <Route path="/admin/goals" element={<AdminGoalsQueuePage />} />
                    <Route path="/admin/goals/:id" element={<AdminGoalDetailPage />} />
                    <Route path="/admin/submissions" element={<AdminSubmissionsQueuePage />} />
                    <Route path="/admin/submissions/:id" element={<AdminSubmissionDetailPage />} />
                    <Route path="/admin/consistency" element={<AdminConsistencyPage />} />
                    <Route path="/admin/eligibility" element={<AdminEligibilityPage />} />
                    <Route path="/admin/reports" element={<AdminReportsPage />} />
                    <Route path="/admin/exports" element={<AdminExportsPage />} />
                    <Route path="/admin/notifications" element={<AdminAnnouncementsPage />} />
                    <Route path="/admin/audit-logs" element={<AdminAuditLogsPage />} />
                    <Route path="/admin/settings" element={<AdminSettingsPage />} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
          <Toaster position="top-right" richColors />
        </AppAuthProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
