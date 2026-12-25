import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { StudentLayout } from "@/layouts/StudentLayout";
import { StudentDashboardPage } from "@/pages/student/StudentDashboardPage";
import { CalendarPage, ProfilePage } from "@/pages/student/ProfileAndHistoryPages";
import { NotificationsPage, ResultPage } from "@/pages/student/UtilityPages";
import type { StudentDashboardData } from "@/services/dashboard.service";

const mockRefetch = vi.fn();
let mockDashboardResult: {
  data: StudentDashboardData | undefined;
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  refetch: typeof mockRefetch;
};

vi.mock("@/hooks/useStudentDashboard", () => ({
  useStudentDashboard: () => mockDashboardResult,
}));

vi.mock("@/providers/AuthProvider", () => ({
  useAppAuth: () => ({
    user: {
      id: "user-1",
      email: "ebin@gmail.com",
      fullName: "Ebin Reji",
      avatarUrl: null,
      role: "user",
      onboardingCompleted: true,
    },
    studentProfile: {
      uid: "user-1",
      fullName: "Ebin Reji",
      department: "Computer Science & Engineering (AI)",
      division: "A",
      semester: "S5",
      academicYear: "Third Year",
      muId: "ebin@mulearn",
      linkedinUrl: "https://www.linkedin.com/in/ebin-reji",
      contactNumber: "+91 9876547643",
    },
    unreadNotificationCount: 1,
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshSession: vi.fn().mockResolvedValue(undefined),
  }),
}));

describe("Redesigned Student Portal Dashboard & Sidebar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDashboardResult = {
      isLoading: false,
      isError: false,
      error: null,
      refetch: mockRefetch,
      data: {
        challenge: {
          id: "audere_26",
          name: "AUDERE ’26",
          description: "30-day consistency challenge",
          durationDays: 30,
          activityStartDate: "2027-01-04",
          activityEndDate: "2027-02-02",
          timezone: "Asia/Kolkata",
          status: "upcoming",
          requiredHashtags: ["#mulearn"],
          config: {
            allowDisqualifiedSubmissions: false,
            eligibleDepartments: ["CSE"],
          },
        } as unknown as StudentDashboardData["challenge"],
        schedule: [],
        enrollmentId: "audere_26_user-1",
        goal: null,
        consistency: {
          totalDays: 30,
          submittedDays: 0,
          verifiedDays: 0,
          pendingReviewDays: 0,
          rejectedDays: 0,
          missedDays: 0,
          currentStreak: 0,
          longestStreak: 0,
          totalMulearnTasks: 0,
          submissionCompletionPercent: 0,
          verifiedCompletionPercent: 0,
          upcomingDays: 30,
          eligibilityStatus: "not_started",
          eligibilityReason: "Pre-challenge phase.",
          firstMissedDay: null,
          days: [
            {
              dayNumber: 1,
              activityDate: "2027-01-04",
              submissionOpenAt: "2027-01-05T00:00:00+05:30",
              effectiveCloseAt: "2027-01-06T00:00:00+05:30",
              status: "upcoming",
            } as unknown as StudentDashboardData["consistency"]["days"][number],
            {
              dayNumber: 2,
              activityDate: "2027-01-05",
              submissionOpenAt: "2027-01-06T00:00:00+05:30",
              effectiveCloseAt: "2027-01-07T00:00:00+05:30",
              status: "upcoming",
            } as unknown as StudentDashboardData["consistency"]["days"][number],
          ],
        },
        currentProgrammeDay: 0,
        activeWindow: null,
        activeDaySubmission: null,
        nextWindow: null,
        submissions: [],
        notifications: [
          {
            id: "n-1",
            type: "goal_approved",
            title: "Personal goal approved",
            message: "Your personal goal has been approved.",
            resourceType: "personal_goal",
            resourceId: "audere_26_user-1",
            isRead: false,
            createdAt: "2026-12-25T04:22:00.000Z",
          },
          {
            id: "n-2",
            type: "welcome",
            title: "Welcome to µMENT",
            message: "Your AUDERE ’26 registration is complete.",
            resourceType: null,
            resourceId: null,
            isRead: true,
            createdAt: "2026-12-19T13:54:00.000Z",
          },
        ],
        announcements: [],
      },
    };
  });

  it("renders sidebar layout, greeting, goal CTA banner, KPI overview, and interactive monthly calendar", () => {
    render(
      <MemoryRouter initialEntries={["/student/dashboard"]}>
        <Routes>
          <Route element={<StudentLayout />}>
            <Route path="/student/dashboard" element={<StudentDashboardPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Student Portal · AUDERE ’26")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back, Ebin." })).toBeInTheDocument();
    expect(screen.getByText("AUDERE ’26 · Pre-challenge")).toBeInTheDocument();

    expect(
      screen.getByRole("heading", { name: "Set your 30-day personal goal" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create personal goal" })).toHaveAttribute(
      "href",
      "/student/goal",
    );

    expect(screen.getByText("Challenge overview")).toBeInTheDocument();
    expect(screen.getByText("Current streak")).toBeInTheDocument();
    expect(screen.getByText("Submitted days")).toBeInTheDocument();
    expect(screen.getByText("Verified days")).toBeInTheDocument();
    expect(screen.getByText("Activity summary")).toBeInTheDocument();
    expect(screen.getByText("No goal submitted yet")).toBeInTheDocument();
    expect(screen.getByText("No active announcements.")).toBeInTheDocument();

    // Monthly calendar month navigation & challenge day cell modal
    expect(screen.getByRole("heading", { name: "30-day progress calendar" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    expect(screen.getByText(/January 2027/i)).toBeInTheDocument();

    const day1Cell = screen.getByRole("button", { name: /Day 1, 2027-01-04/i });
    fireEvent.click(day1Cell);
    expect(screen.getByText("Day 1 · 2027-01-04")).toBeInTheDocument();
  });

  it("renders 30-Day Consistency Calendar split view and interactive Day inspector panel", () => {
    render(
      <MemoryRouter initialEntries={["/student/calendar"]}>
        <Routes>
          <Route element={<StudentLayout />}>
            <Route path="/student/calendar" element={<CalendarPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "30-Day Consistency Calendar" })).toBeInTheDocument();
    expect(screen.getByText("0 of 30 days verified")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Day 1" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Day 2, 2027-01-05/i }));
    expect(screen.getByRole("heading", { name: "Day 2" })).toBeInTheDocument();
    expect(screen.getByText("No activity submitted yet.")).toBeInTheDocument();
  });

  it("renders redesigned Student Profile layout with masked contact, 6-metric strip, calendar, goal, and timeline", () => {
    render(
      <MemoryRouter initialEntries={["/student/profile"]}>
        <Routes>
          <Route element={<StudentLayout />}>
            <Route path="/student/profile" element={<ProfilePage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByText(/••••••7643/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Edit details/i })).toHaveAttribute(
      "href",
      "/student/profile/edit",
    );
    expect(screen.getByRole("heading", { name: "30-day consistency calendar" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Personal goal" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Activity timeline" })).toBeInTheDocument();
    expect(screen.getByText("No daily activities logged yet.")).toBeInTheDocument();
  });

  it("renders Notifications split inbox with tabs, filtering, and reading detail pane", () => {
    const qc = new QueryClient();
    render(
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={["/student/notifications"]}>
          <Routes>
            <Route element={<StudentLayout />}>
              <Route path="/student/notifications" element={<NotificationsPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(screen.getByRole("heading", { name: "Notifications & Feedback" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "All" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Unread (1)" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Personal goal approved" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Welcome to µMENT/i }));
    expect(screen.getByRole("heading", { name: "Welcome to µMENT" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Announcements" }));
    expect(screen.getByText("No active announcements.")).toBeInTheDocument();
  });

  it("renders AUDERE ’26 Programme Result with eligibility card, submission summary, streak strip, and requirements checklist", () => {
    render(
      <MemoryRouter initialEntries={["/student/result"]}>
        <Routes>
          <Route element={<StudentLayout />}>
            <Route path="/student/result" element={<ResultPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByRole("heading", { name: "AUDERE ’26 Programme Result" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Completion eligibility" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Submission summary" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Consistency & activity" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Completion requirements" })).toBeInTheDocument();
    expect(screen.getByText("Submit all 30 daily activities on time")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View my submissions" })).toHaveAttribute(
      "href",
      "/student/submissions",
    );
  });
});
