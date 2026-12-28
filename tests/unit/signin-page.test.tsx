import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthEntryPage } from "@/pages/authentication/AuthEntryPage";
import type { AuthContextValue } from "@/providers/AuthProvider";

const mockSignIn = vi.fn().mockResolvedValue(undefined);
const mockSignUp = vi.fn().mockResolvedValue(undefined);
let mockAuthState: AuthContextValue;

vi.mock("@/providers/AuthProvider", () => ({
  useAppAuth: () => mockAuthState,
}));

function renderAuthRoute(initialPath: "/login" | "/register") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Routes>
        <Route path="/login" element={<AuthEntryPage mode="login" />} />
        <Route path="/register" element={<AuthEntryPage mode="register" />} />
        <Route path="/student/dashboard" element={<div>Student Dashboard</div>} />
        <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
        <Route path="/onboarding" element={<div>Onboarding</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Sign In page redesign & auth preservation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState = {
      firebaseUser: null,
      appUser: null,
      user: null,
      studentProfile: null,
      challenge: null,
      goal: null,
      unreadNotificationCount: 0,
      isAuthenticated: false,
      isLoading: false,
      isAdmin: false,
      isMentor: false,
      onboardingCompleted: false,
      authError: null,
      firebaseReady: true,
      signIn: mockSignIn,
      signUp: mockSignUp,
      signOut: vi.fn().mockResolvedValue(undefined),
      refreshSession: vi.fn().mockResolvedValue(undefined),
      getAccessToken: vi.fn().mockResolvedValue(null),
    };
  });

  it("renders the redesigned Sign In page layout, copy, routes, and triggers real signIn on click", () => {
    renderAuthRoute("/login");

    expect(screen.getByText(/AUDERE ’26 • µLearn SBC/i)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Welcome back." })).toBeInTheDocument();
    expect(
      screen.getByText(/Sign in with the Google account linked to your µMENT registration./i),
    ).toBeInTheDocument();
    expect(screen.getByText("Show up. Every day.")).toBeInTheDocument();
    expect(
      screen.getByText((_content, node) => node?.tagName === "P" && node.textContent === "30 days. One goal."),
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /µMENT/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /Back to home/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: "Register now" })).toHaveAttribute("href", "/register");
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");

    const googleBtn = screen.getByRole("button", { name: "Sign in with Google" });
    fireEvent.click(googleBtn);
    expect(mockSignIn).toHaveBeenCalledTimes(1);

    const muBtn = screen.getByRole("button", { name: /Interactive 3D µMENT icon/i });
    fireEvent.click(muBtn);
  });

  it("displays authError and Firebase config fallback states accurately", () => {
    mockAuthState = {
      ...mockAuthState,
      authError: "Google sign-in popup was closed.",
      firebaseReady: false,
    };

    renderAuthRoute("/login");
    expect(screen.getByRole("alert")).toHaveTextContent("Google sign-in popup was closed.");
    expect(screen.getByRole("status")).toHaveTextContent(/VITE_FIREBASE_API_KEY/i);
  });

  it("redirects authenticated users according to role and onboarding status", () => {
    mockAuthState = {
      ...mockAuthState,
      isAuthenticated: true,
      onboardingCompleted: true,
    };

    renderAuthRoute("/login");
    expect(screen.getByText("Student Dashboard")).toBeInTheDocument();
  });

  it("preserves the existing Register page untouched", () => {
    renderAuthRoute("/register");
    expect(screen.getByRole("heading", { name: "Register for µMENT" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();
  });
});
