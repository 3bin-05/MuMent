import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { FaqPage, MULEARN_ACCOUNT_VIDEO_URL } from "@/pages/public/FaqPage";

function renderFaq() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/faq"]}>
        <FaqPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Redesigned FAQ page", () => {
  it("renders hero, search bar, category filters, default open items, and contact CTA", () => {
    renderFaq();

    expect(
      screen.getByRole("heading", { level: 1, name: "Everything you need to know." })
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("Search questions...")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All questions" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Getting started" })).toBeInTheDocument();

    // Default expanded items matching mockup
    expect(
      screen.getByText(/A 30-day consistency and upskilling challenge under AUDERE/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Submit the previous day’s activity between 00:00 and 23:59 IST/i)
    ).toBeInTheDocument();

    expect(screen.getByRole("link", { name: /Contact µLearn SBC/i })).toHaveAttribute(
      "href",
      "/contact"
    );
  });

  it("shows mandatory µLearn account notice and video guide link under Getting started", () => {
    renderFaq();

    fireEvent.click(screen.getByRole("button", { name: "What if I don’t have a µ-ID?" }));
    expect(screen.getByText(/µLearn account \(µ-ID\) is mandatory/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Watch the µLearn account creation video guide/i })
    ).toHaveAttribute("href", MULEARN_ACCOUNT_VIDEO_URL);
  });

  it("filters by category and search input", () => {
    renderFaq();

    fireEvent.click(screen.getByRole("button", { name: "Technical support" }));
    expect(
      screen.getByRole("button", { name: "What if the platform experiences an outage?" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "What is µMENT?" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "All questions" }));
    fireEvent.change(screen.getByPlaceholderText("Search questions..."), {
      target: { value: "IBS Software" },
    });
    expect(
      screen.getByRole("button", { name: "How do I qualify for the IBS Software office visit?" })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "What is µMENT?" })).not.toBeInTheDocument();
  });
});
