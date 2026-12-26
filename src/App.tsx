import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { ErrorBoundary } from "@/components/shared/ErrorBoundary";
import {
  OfflineBanner,
  RequireAdminRole,
  RequireAuth,
  RequireStudentOnboarded,
} from "@/components/shared/RouteGuards";
import { AppAuthProvider } from "@/providers/AuthProvider";
import { PublicLayout } from "@/layouts/PublicLayout";
import { HomePage } from "@/pages/public/HomePage";

// Lazy-loaded secondary public, auth, and authenticated portal bundles
const AuderePage = lazy(() =>
  import("@/pages/public/AuderePage").then((m) => ({ default: m.AuderePage }))
);
const AboutPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.AboutPage }))
);
const HowItWorksPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.HowItWorksPage }))
);
const RulesPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.RulesPage }))
);
const FaqPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.FaqPage }))
);
const PrivacyPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.PrivacyPage }))
);
const TermsPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.TermsPage }))
);
const ContactPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.ContactPage }))
);
const StatusPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.StatusPage }))
);
const NotFoundPage = lazy(() =>
  import("@/pages/public/PublicInfoPages").then((m) => ({ default: m.NotFoundPage }))
);
const AuthEntryPage = lazy(() =>
  import("@/pages/authentication/AuthEntryPage").then((m) => ({ default: m.AuthEntryPage }))
);
const OnboardingPage = lazy(() =>
  import("@/pages/student/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const StudentLayout = lazy(() =>
  import("@/layouts/StudentLayout").then((m) => ({ default: m.StudentLayout }))
);
const StudentDashboardPage = lazy(() =>
  import("@/pages/student/StudentDashboardPage").then((m) => ({ default: m.StudentDashboardPage }))
);
const PersonalGoalPage = lazy(() =>
  import("@/pages/student/PersonalGoalPage").then((m) => ({ default: m.PersonalGoalPage }))
);
const DailySubmitPage = lazy(() =>
  import("@/pages/student/DailySubmitPage").then((m) => ({ default: m.DailySubmitPage }))
);
const CalendarPage = lazy(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({ default: m.CalendarPage }))
);
const SubmissionsHistoryPage = lazy(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({
    default: m.SubmissionsHistoryPage,
  }))
);
const SubmissionDetailPage = lazy(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({
    default: m.SubmissionDetailPage,
  }))
);
const ProfilePage = lazy(() =>
  import("@/pages/student/ProfileAndHistoryPages").then((m) => ({ default: m.ProfilePage }))
);
const ProfileEditPage = lazy(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.ProfileEditPage }))
);
const NotificationsPage = lazy(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.NotificationsPage }))
);
const ResultPage = lazy(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.ResultPage }))
);
const SettingsPage = lazy(() =>
  import("@/pages/student/UtilityPages").then((m) => ({ default: m.SettingsPage }))
);

const AdminLayout = lazy(() =>
  import("@/layouts/AdminLayout").then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboardPage = lazy(() =>
  import("@/pages/admin/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminParticipantsPage = lazy(() =>
  import("@/pages/admin/ParticipantsPages").then((m) => ({ default: m.AdminParticipantsPage }))
);
const AdminParticipantDetailPage = lazy(() =>
  import("@/pages/admin/ParticipantsPages").then((m) => ({
    default: m.AdminParticipantDetailPage,
  }))
);
const AdminGoalsQueuePage = lazy(() =>
  import("@/pages/admin/GoalReviewPages").then((m) => ({ default: m.AdminGoalsQueuePage }))
);
const AdminGoalDetailPage = lazy(() =>
  import("@/pages/admin/GoalReviewPages").then((m) => ({ default: m.AdminGoalDetailPage }))
);
const AdminSubmissionsQueuePage = lazy(() =>
  import("@/pages/admin/SubmissionReviewPages").then((m) => ({
    default: m.AdminSubmissionsQueuePage,
  }))
);
const AdminSubmissionDetailPage = lazy(() =>
  import("@/pages/admin/SubmissionReviewPages").then((m) => ({
    default: m.AdminSubmissionDetailPage,
  }))
);
const AdminConsistencyPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminConsistencyPage }))
);
const AdminEligibilityPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminEligibilityPage }))
);
const AdminReportsPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminReportsPage }))
);
const AdminExportsPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminExportsPage }))
);
const AdminAnnouncementsPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminAnnouncementsPage }))
);
const AdminAuditLogsPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminAuditLogsPage }))
);
const AdminSettingsPage = lazy(() =>
  import("@/pages/admin/OperationsPages").then((m) => ({ default: m.AdminSettingsPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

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
            <OfflineBanner />
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Redesigned Home, AUDERE ’26 & Sign In Pages */}
                <Route path="/" element={<HomePage />} />
                <Route path="/audere" element={<AuderePage />} />
                <Route path="/login" element={<AuthEntryPage mode="login" />} />

                {/* Public Routes */}
                <Route element={<PublicLayout />}>
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/how-it-works" element={<HowItWorksPage />} />
                  <Route path="/rules" element={<RulesPage />} />
                  <Route path="/faq" element={<FaqPage />} />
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

                {/* Authenticated Administrator Portal */}
                <Route element={<RequireAdminRole />}>
                  <Route element={<AdminLayout />}>
                    <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                    <Route path="/admin/participants" element={<AdminParticipantsPage />} />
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
