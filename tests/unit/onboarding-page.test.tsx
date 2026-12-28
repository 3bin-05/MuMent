import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { OnboardingPage } from "@/pages/student/OnboardingPage";
import type { AuthContextValue } from "@/providers/AuthProvider";

const mockCompleteOnboarding = vi.fn().mockResolvedValue({ id: "user-1" });
const mockOptimizeImage = vi.fn().mockResolvedValue(new File(["webp"], "avatar.webp", { type: "image/webp" }));
const mockUploadCloudinary = vi.fn().mockResolvedValue({
  evidenceId: "ev-1",
  secureUrl: "https://cdn.example.com/avatar.webp",
});
const mockRefreshSession = vi.fn().mockResolvedValue(undefined);
const mockGetAccessToken = vi.fn().mockResolvedValue("token-123");

let mockAuthState: AuthContextValue;

vi.mock("@/providers/AuthProvider", () => ({
  useAppAuth: () => mockAuthState,
}));

vi.mock("@/lib/firebase/firestore", () => ({
  getFirestoreDb: () => ({ app: "mock-db" }),
}));

vi.mock("firebase/firestore", () => ({
  doc: vi.fn((_db: unknown, col: string, id: string) => ({ col, id })),
  getDoc: vi.fn().mockResolvedValue({ exists: () => false, data: () => null }),
}));

vi.mock("@/services/user.service", () => ({
  completeStudentOnboarding: (...args: unknown[]) => mockCompleteOnboarding(...args),
}));

vi.mock("@/services/imageOptimization", () => ({
  optimizeImageForUpload: (...args: unknown[]) => mockOptimizeImage(...args),
}));

vi.mock("@/services/cloudinary.service", () => ({
  uploadMediaToCloudinary: (...args: unknown[]) => mockUploadCloudinary(...args),
}));

function renderOnboarding() {
  return render(
    <MemoryRouter initialEntries={["/onboarding"]}>
      <Routes>
        <Route path="/onboarding" element={<OnboardingPage />} />
        <Route path="/student/goal" element={<div>Personal Goal Route</div>} />
        <Route path="/student/dashboard" element={<div>Student Dashboard</div>} />
        <Route path="/admin/dashboard" element={<div>Admin Dashboard</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("OnboardingPage 4-step registration redesign", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.sessionStorage.clear();
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }

    const mockUser = {
      id: "user-1",
      workosUserId: "user-1",
      email: "student@gmail.com",
      normalizedEmail: "student@gmail.com",
      fullName: "Ebin Reji",
      avatarUrl: "https://lh3.googleusercontent.com/avatar.jpg",
      role: "user" as const,
      onboardingCompleted: false,
      accountStatus: "active" as const,
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };

    mockAuthState = {
      firebaseUser: null,
      appUser: mockUser,
      user: mockUser,
      studentProfile: null,
      challenge: null,
      goal: null,
      unreadNotificationCount: 0,
      isAuthenticated: true,
      isLoading: false,
      isAdmin: false,
      isMentor: false,
      onboardingCompleted: false,
      authError: null,
      firebaseReady: true,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      refreshSession: mockRefreshSession,
      getAccessToken: mockGetAccessToken,
    };
  });

  it("blocks invalid progression, preserves values across steps, validates Step 2, handles Step 3 photo, enforces official Step 4 rules, and submits", async () => {
    renderOnboarding();

    // Step 1 verification
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Personal & academic details" })).toBeInTheDocument();
    const emailInput = screen.getByLabelText("Verified email") as HTMLInputElement;
    expect(emailInput.value).toBe("student@gmail.com");
    expect(emailInput).toBeDisabled();
    expect(screen.getByLabelText("Full name")).toHaveValue("Ebin Reji");
    expect(screen.getByRole("button", { name: /Back/i })).toBeDisabled();

    // Cannot bypass Step 1 without department, semester, and division
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Select your department.");
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();

    const academicYearInput = screen.getByLabelText("Academic year") as HTMLInputElement;
    expect(academicYearInput).toHaveAttribute("readonly");
    expect(academicYearInput.value).toBe("");

    // Select department, require semester & division independently, and verify academic year mapping
    fireEvent.click(screen.getByRole("combobox", { name: "Department" }));
    fireEvent.click(await screen.findByRole("option", { name: /Computer Science & Engineering \(CSE\)/i }));

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Select your class / semester.");

    fireEvent.click(screen.getByRole("combobox", { name: "Class / Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: "S2" }));
    expect(academicYearInput.value).toBe("First Year");

    fireEvent.click(screen.getByRole("combobox", { name: "Class / Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: "S4" }));
    expect(academicYearInput.value).toBe("Second Year");

    fireEvent.click(screen.getByRole("combobox", { name: "Class / Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: "S6" }));
    expect(academicYearInput.value).toBe("Third Year");

    fireEvent.click(screen.getByRole("combobox", { name: "Class / Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: "S8" }));
    expect(academicYearInput.value).toBe("Fourth Year");

    // Missing division blocks progression
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Select your division.");

    fireEvent.click(screen.getByRole("combobox", { name: "Division" }));
    fireEvent.click(await screen.findByRole("option", { name: "D" }));

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 2 verification
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Identity & contact" })).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /Create a µLearn account by following this video guide/i }),
    ).toBeInTheDocument();

    // Invalid Step 2 inputs fail validation
    fireEvent.change(screen.getByLabelText(/µ-ID/i), { target: { value: "x" } });
    fireEvent.change(screen.getByLabelText(/LinkedIn profile URL/i), { target: { value: "https://evil.com/in/fake" } });
    fireEvent.change(screen.getByLabelText(/Phone \/ WhatsApp/i), { target: { value: "123" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByText("Step 2 of 4")).toBeInTheDocument();

    // Enter valid Step 2 details
    fireEvent.change(screen.getByLabelText(/µ-ID/i), { target: { value: "ebin@mulearn" } });
    fireEvent.change(screen.getByLabelText(/LinkedIn profile URL/i), {
      target: { value: "https://www.linkedin.com/in/ebin-reji" },
    });
    fireEvent.change(screen.getByLabelText(/Phone \/ WhatsApp/i), {
      target: { value: "+91 98765 43210" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 3 verification & back/forward persistence
    expect(await screen.findByText("Step 3 of 4")).toBeInTheDocument();
    expect(await screen.findByText("Current profile photo")).toBeInTheDocument();
    expect(screen.getByText(/Optional\. Images are automatically optimized to WebP \(max 500 KB\)\./i)).toBeInTheDocument();

    // Custom upload works via existing optimizer + Cloudinary flow
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new File(["avatar-bytes"], "me.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });
    await waitFor(() => {
      expect(mockOptimizeImage).toHaveBeenCalledWith(mockFile, "profile_avatar");
      expect(mockUploadCloudinary).toHaveBeenCalledTimes(1);
    });

    // Navigating backward preserves Step 2 values
    fireEvent.click(screen.getByRole("button", { name: /Back/i }));
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
    expect(await screen.findByLabelText(/µ-ID/i)).toHaveValue("ebin@mulearn");

    // Advance cleanly to Step 4
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));
    expect(await screen.findByText("Step 3 of 4")).toBeInTheDocument();
    await screen.findByText("Current profile photo");
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 4 verification (official rules preserved)
    expect(await screen.findByText("Step 4 of 4")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Programme rules" })).toBeInTheDocument();
    expect(
      await screen.findByText("Daily activity towards my approved personal goal is mandatory."),
    ).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: /Complete registration/i });
    expect(submitBtn).toBeDisabled();

    // Accept rules and submit
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submitBtn).toBeEnabled();
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
      expect(mockRefreshSession).toHaveBeenCalledTimes(1);
      expect(screen.getByText("Personal Goal Route")).toBeInTheDocument();
    });
  }, 15_000);

  it("redirects admins and already-onboarded students away from onboarding", () => {
    mockAuthState.isAdmin = true;
    const first = renderOnboarding();
    expect(screen.getByText("Admin Dashboard")).toBeInTheDocument();
    first.unmount();

    mockAuthState.isAdmin = false;
    mockAuthState.onboardingCompleted = true;
    renderOnboarding();
    expect(screen.getByText("Student Dashboard")).toBeInTheDocument();
  });
});
