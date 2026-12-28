import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { HomePage } from "@/pages/public/HomePage";

function renderHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Public website resilience", () => {
  it("renders public homepage cleanly even when /api/challenge fails (simulated DB outage)", () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Simulated DB outage"));

    renderHome();

    expect(
      screen.getByRole("heading", { name: /30 Days of Consistency, One Goal at a Time/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/AUDERE ’26 • µLearn SBC/i)).toBeInTheDocument();

    vi.restoreAllMocks();
  });

  it("wires navigation, CTAs, illustrations, and mobile menu drawer correctly", () => {
    renderHome();

    expect(screen.getByRole("link", { name: /Register \/ Log In/i })).toHaveAttribute(
      "href",
      "/login"
    );
    expect(screen.getByRole("link", { name: /Start Your Journey/i })).toHaveAttribute(
      "href",
      "/login"
    );
    expect(screen.getByRole("link", { name: /Register Now/i })).toHaveAttribute(
      "href",
      "/register"
    );
    expect(screen.getByRole("link", { name: /^FAQ$/i })).toHaveAttribute("href", "/faq");
    expect(
      screen.getByRole("heading", { name: /Beyond the 30 Days/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /An opportunity to visit IBS Software/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore IBS Software/i })).toHaveAttribute(
      "href",
      "https://www.ibsplc.com"
    );
    expect(screen.getByRole("link", { name: /µLearn SBC/i })).toHaveAttribute(
      "href",
      "https://mulearn-sbc.vercel.app"
    );
    const audereLinks = screen.getAllByRole("link", { name: /AUDERE ’26/i });
    expect(audereLinks.length).toBeGreaterThanOrEqual(2);
    for (const link of audereLinks) {
      expect(link).toHaveAttribute("href", "/audere");
    }
    expect(screen.queryByRole("link", { name: /^Leaderboard$/i })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^IBS Software$/i })).toHaveAttribute(
      "href",
      "https://www.ibsplc.com"
    );
    expect(screen.getByRole("link", { name: /µLearn Foundation/i })).toHaveAttribute(
      "href",
      "https://www.mulearn.org"
    );

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(8);
    for (const img of images) {
      expect(img.getAttribute("src")).toBeTruthy();
    }

    const openBtn = screen.getByRole("button", { name: /Open navigation menu/i });
    expect(screen.queryByRole("dialog", { name: /Mobile navigation/i })).not.toBeInTheDocument();

    fireEvent.click(openBtn);
    expect(screen.getByRole("dialog", { name: /Mobile navigation/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Close navigation menu/i }));
    expect(screen.queryByRole("dialog", { name: /Mobile navigation/i })).not.toBeInTheDocument();
  });
});
