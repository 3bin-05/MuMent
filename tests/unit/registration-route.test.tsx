import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { App } from "@/App";

const mockCompleteOnboarding = vi.fn().mockResolvedValue({ id: "user-1" });
const mockOptimizeImage = vi.fn().mockResolvedValue(
  new File(["webp-bytes"], "avatar.webp", { type: "image/webp" }),
);
const mockUploadCloudinary = vi.fn().mockResolvedValue({
  evidenceId: "ev-1",
  secureUrl: "https://cdn.example.com/avatar.webp",
});
const mockRefreshSession = vi.fn().mockResolvedValue(undefined);
const mockGetAccessToken = vi.fn().mockResolvedValue("token-123");

let session: {
  isAuthenticated: boolean;
  isLoading: boolean;
  firebaseReady: boolean;
  isAdmin: boolean;
  onboardingCompleted: boolean;
  authError: string | null;
  signUp: ReturnType<typeof vi.fn>;
  signIn: ReturnType<typeof vi.fn>;
  signOut: ReturnType<typeof vi.fn>;
  refreshSession: typeof mockRefreshSession;
  getAccessToken: typeof mockGetAccessToken;
  user: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl?: string;
    onboardingCompleted?: boolean;
  } | null;
  appUser: {
    id: string;
    email: string;
    fullName: string;
    avatarUrl?: string;
    onboardingCompleted?: boolean;
  } | null;
};

vi.mock("@/providers/AuthProvider", () => ({
  AppAuthProvider: ({ children }: { children: ReactNode }) => children,
  useAppAuth: () => session,
  useOptionalAppAuth: () => session,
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

describe("/register direct 4-step registration route", () => {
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

    session = {
      isAuthenticated: false,
      isLoading: false,
      firebaseReady: true,
      isAdmin: false,
      onboardingCompleted: false,
      authError: null,
      signUp: vi.fn().mockResolvedValue(undefined),
      signIn: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
      refreshSession: mockRefreshSession,
      getAccessToken: mockGetAccessToken,
      user: null,
      appUser: null,
    };
  });

  it("opens Step 1 directly on /register with an editable email and completes onboarding after Step 4 Google auth", async () => {
    window.history.replaceState(null, "", "/register");
    const view = render(<App />);

    // Step 1 opens immediately without any "Continue with Google" screen
    expect(
      await screen.findByRole("heading", { name: "Personal & academic details" }, { timeout: 5000 })
    ).toBeVisible();
    expect(screen.getByText("Step 1 of 4")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Registration steps" })).toBeVisible();
    expect(screen.getByAltText(/3D student identity card/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Continue with Google" })).toBeNull();
    expect(screen.queryByLabelText("Verified email")).toBeNull();

    const emailInput = screen.getByLabelText("Email") as HTMLInputElement;
    expect(emailInput).toBeEnabled();

    fireEvent.change(emailInput, { target: { value: "ebin.reji@gmail.com" } });
    fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Ebin Reji" } });
    fireEvent.click(screen.getByRole("combobox", { name: "Department" }));
    fireEvent.click(await screen.findByRole("option", { name: /Computer Science & Engineering \(CSE\)/i }));
    fireEvent.click(screen.getByRole("combobox", { name: "Class / Semester" }));
    fireEvent.click(await screen.findByRole("option", { name: "S5" }));
    expect(screen.getByLabelText("Academic year")).toHaveValue("Third Year");
    fireEvent.click(screen.getByRole("combobox", { name: "Division" }));
    fireEvent.click(await screen.findByRole("option", { name: "C" }));
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 2
    expect(await screen.findByText("Step 2 of 4")).toBeInTheDocument();
    const muIdInput = await screen.findByLabelText(/µ-ID/i);
    fireEvent.change(muIdInput, { target: { value: "ebin@mulearn" } });
    fireEvent.change(screen.getByLabelText(/LinkedIn profile URL/i), {
      target: { value: "https://www.linkedin.com/in/ebin-reji" },
    });
    fireEvent.change(screen.getByLabelText(/Phone \/ WhatsApp/i), { target: { value: "+91 98765 43210" } });
    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 3: local optimization & preview before auth (no Cloudinary call yet)
    expect(await screen.findByText("Step 3 of 4")).toBeInTheDocument();
    await screen.findByText("Current profile photo");
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new File(["avatar-bytes"], "me.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });
    await waitFor(() => {
      expect(mockOptimizeImage).toHaveBeenCalledWith(mockFile, "profile_avatar");
      expect(screen.getByRole("button", { name: /Continue/i })).toBeEnabled();
    });
    expect(mockUploadCloudinary).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Continue/i }));

    // Step 4: accept rules and trigger Google auth on Complete registration
    expect(await screen.findByText("Step 4 of 4")).toBeInTheDocument();
    const rulesCheckbox = await screen.findByRole("checkbox");
    fireEvent.click(rulesCheckbox);
    fireEvent.click(screen.getByRole("button", { name: /Complete registration/i }));
    await waitFor(() => {
      expect(session.signUp).toHaveBeenCalledTimes(1);
    });
    expect(mockCompleteOnboarding).not.toHaveBeenCalled();

    // If a mismatched Google account signs in, preserve entered data and block submission
    session.user = {
      id: "user-other",
      email: "other.person@gmail.com",
      fullName: "Other Person",
      avatarUrl: "",
      onboardingCompleted: false,
    };
    session.appUser = session.user;
    session.isAuthenticated = true;
    view.rerender(<App />);

    expect(await screen.findByRole("alert")).toHaveTextContent(/other\.person@gmail\.com/i);
    expect(mockCompleteOnboarding).not.toHaveBeenCalled();

    // Switch to matching Google account and retry submission
    session.user = {
      id: "user-1",
      email: "ebin.reji@gmail.com",
      fullName: "Ebin Reji",
      avatarUrl: "",
      onboardingCompleted: false,
    };
    session.appUser = session.user;
    view.rerender(<App />);
    fireEvent.click(await screen.findByRole("button", { name: /Complete registration/i }));

    await waitFor(() => {
      expect(mockUploadCloudinary).toHaveBeenCalledTimes(1);
      expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1);
      expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    });
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.email).toBe("ebin.reji@gmail.com");
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.input?.semester).toBe("S5");
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.input?.division).toBe("C");
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.input?.academicYear).toBe("Third Year");
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.input?.muId).toBe("ebin@mulearn");
    expect(mockCompleteOnboarding.mock.calls[0]?.[0]?.avatarUrlOverride).toBe(
      "https://cdn.example.com/avatar.webp",
    );
  });
});
