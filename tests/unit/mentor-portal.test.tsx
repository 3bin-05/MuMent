import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { MentorLayout } from "@/layouts/MentorLayout";
import { MentorWorkspacePage } from "@/pages/mentor/MentorWorkspacePage";
import { mapFirestoreUserDoc } from "@/services/auth.service";

const mockAuth = {
  user: {
    id: "mentor_1",
    email: "mentor@sbce.ac.in",
    fullName: "Mentor One",
    role: "mentor",
    avatarUrl: null,
  },
  getAccessToken: vi.fn().mockResolvedValue("fake-token"),
  signOut: vi.fn().mockResolvedValue(undefined),
};

vi.mock("@/providers/AuthProvider", () => ({
  useAppAuth: () => mockAuth,
  useOptionalAppAuth: () => mockAuth,
}));

const mockSummary = {
  pendingSubmissionCount: 2,
  pendingGoalCount: 1,
  assignedStudentCount: 5,
  totalApprovedReviews: 10,
  totalRejectedReviews: 1,
  isActive: true,
  availableForAssignment: true,
};

const mockSubmissions = [
  {
    id: "sub_1",
    type: "submission",
    studentUid: "s1",
    enrollmentId: "audere-26_s1",
    studentName: "Ebin Reji",
    studentMuId: "ebin@mulearn",
    studentDepartment: "CSE",
    dayNumber: 3,
    activityDate: "2026-12-27",
    activityDescription: "Practised React components and built a responsive navbar.",
    linkedinPostUrl: "https://www.linkedin.com/posts/ebin-day-3",
    declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
    taskHashtag: "#cl-react-todo",
    muLearnTasks: [
      {
        id: "task_1",
        title: "React fundamentals",
        taskHashtag: "#cl-react-todo",
        taskUrl: "https://app.mulearn.org/task/react",
      },
    ],
    attachmentCount: 0,
    status: "pending_review",
    reviewerRemarks: null,
    reviewedBy: null,
    reviewedByRole: null,
    version: 1,
    timestamp: "2026-12-28T04:54:00.000Z",
    reviewedAt: null,
  },
  {
    id: "sub_2",
    type: "submission",
    studentUid: "s2",
    enrollmentId: "audere-26_s2",
    studentName: "Ashik",
    studentMuId: "ashik@mulearn",
    studentDepartment: "AI",
    dayNumber: 3,
    activityDate: "2026-12-27",
    activityDescription: "Built a Python scraper.",
    linkedinPostUrl: "https://www.linkedin.com/posts/ashik-day-3",
    declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
    taskHashtag: "#cl-py-basics",
    muLearnTasks: [
      { id: "task_1", title: "Python basics", taskHashtag: "#cl-py-basics", taskUrl: null },
    ],
    attachmentCount: 0,
    status: "pending_review",
    reviewerRemarks: null,
    reviewedBy: null,
    reviewedByRole: null,
    version: 1,
    timestamp: "2026-12-28T05:07:00.000Z",
    reviewedAt: null,
  },
];

const mockGoals = [
  {
    id: "audere-26_s1",
    type: "goal",
    studentUid: "s1",
    studentName: "Ebin Reji",
    studentMuId: "ebin@mulearn",
    studentDepartment: "CSE",
    title: "Learn full-stack development",
    category: "Technical learning",
    description: "Practise frontend and backend development every day.",
    expectedOutcome: "Build and deploy a complete full-stack application.",
    status: "pending_review",
    reviewerRemarks: null,
    reviewedBy: null,
    reviewedByRole: null,
    version: 1,
    timestamp: "2026-12-28T04:00:00.000Z",
    reviewedAt: null,
  },
];

vi.mock("@/services/mentor.service", () => ({
  fetchMentorSummary: vi.fn(() => Promise.resolve(mockSummary)),
  fetchMentorQueue: vi.fn((_token, params: { type: string }) =>
    Promise.resolve({
      type: params.type,
      status: "pending_review",
      items: params.type === "goals" ? mockGoals : mockSubmissions,
      hasMore: false,
      nextCursor: null,
    })
  ),
  fetchMentorDetail: vi.fn((_token, _type, id: string) =>
    Promise.resolve({
      type: "submission",
      item: {
        ...mockSubmissions.find((s) => s.id === id)!,
        approvedGoalTitle: "Study full-stack development",
        learningSummary: null,
        additionalEvidenceUrl: null,
        attachments: [],
        reviewHistory: [],
      },
    })
  ),
  submitSubmissionReview: vi.fn(() =>
    Promise.resolve({ ok: true, submission: { id: "sub_1", status: "verified", version: 2 } })
  ),
  submitGoalReview: vi.fn(() =>
    Promise.resolve({ ok: true, goal: { id: "audere-26_s1", verificationStatus: "approved", version: 2 } })
  ),
}));

function renderMentor() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/mentor"]}>
        <Routes>
          <Route element={<MentorLayout />}>
            <Route path="/mentor" element={<MentorWorkspacePage mode="pending" />} />
            <Route path="/mentor/waiting" element={<MentorWorkspacePage mode="pending" />} />
            <Route path="/mentor/approved" element={<MentorWorkspacePage mode="approved" />} />
            <Route path="/mentor/rejected" element={<MentorWorkspacePage mode="rejected" />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Mentor Portal & Unified Review Workspace", () => {
  it("renders only the 4 review sidebar options, waiting badge, segmented switch, and split-pane details", async () => {
    renderMentor();

    expect(screen.getByRole("link", { name: /^Reviews$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Waiting for approval/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Approved$/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Rejected$/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Leaderboard/i })).not.toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText("Practised React components and built a responsive navbar.")).toBeInTheDocument();
    });
    expect(screen.getByText("#cl-react-todo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Approve & next/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Reject$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Skip for now/i })).toBeInTheDocument();
  });

  it("switches to Personal goals tab cleanly and requires reason before confirming rejection", async () => {
    renderMentor();

    fireEvent.click(screen.getByRole("tab", { name: /Personal goals/i }));
    await waitFor(() => {
      expect(screen.getByText("Learn full-stack development")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /^Reject$/i }));
    const confirmBtn = screen.getByRole("button", { name: /Confirm rejection/i });
    expect(confirmBtn).toBeDisabled();

    fireEvent.change(screen.getByLabelText(/Rejection reason/i), {
      target: { value: "Please define a more measurable 30-day outcome." },
    });
    expect(confirmBtn).not.toBeDisabled();
  });

  it("skips current item without calling review API", async () => {
    const { submitSubmissionReview } = await import("@/services/mentor.service");
    renderMentor();

    await waitFor(() => {
      expect(screen.getByText("Practised React components and built a responsive navbar.")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Skip for now/i }));
    await waitFor(() => {
      expect(screen.getByText("Built a Python scraper.")).toBeInTheDocument();
    });
    expect(submitSubmissionReview).not.toHaveBeenCalled();
  });

  it("preserves all three roles (user, mentor, admin) in mapFirestoreUserDoc", () => {
    const base = { email: "test@sbce.ac.in", accountStatus: "active", onboardingCompleted: true };
    expect(mapFirestoreUserDoc("u1", { ...base, role: "user" }).role).toBe("user");
    expect(mapFirestoreUserDoc("m1", { ...base, role: "mentor" }).role).toBe("mentor");
    expect(mapFirestoreUserDoc("a1", { ...base, role: "admin" }).role).toBe("admin");
    expect(mapFirestoreUserDoc("x1", { ...base, role: "unknown" }).role).toBe("user");
  });
});
