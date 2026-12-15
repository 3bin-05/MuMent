import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { HomePage } from "@/pages/public/HomePage";

describe("Public website resilience", () => {
  it("renders public homepage cleanly even when /api/challenge fails (simulated DB outage)", () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("Simulated DB outage"));

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <HomePage />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(
      screen.getByRole("heading", { name: /30 days\. One goal\. Show up every day\./i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Published upon coordinator configuration/i)).toBeInTheDocument();

    vi.restoreAllMocks();
  });
});
