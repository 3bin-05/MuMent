import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AuderePage } from "@/pages/public/AuderePage";

describe("AUDERE ’26 public page", () => {
  it("renders hero, Why AUDERE ’26 pillars, Meet µMENT section, and Beyond the 30 days reward card", () => {
    render(
      <MemoryRouter initialEntries={["/audere"]}>
        <AuderePage />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /Back to home/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("heading", { level: 1, name: /AUDERE\s*’26/i })).toBeInTheDocument();
    expect(screen.getByText(/Dare to begin\. Grow every day\./i)).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: /Why AUDERE ’26\?/i })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Build consistency" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Learn by doing" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Stay accountable" })).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: /Meet\s*µ\s*MENT/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Explore the challenge/i })).toHaveAttribute(
      "href",
      "/#challenge",
    );
    expect(screen.getByRole("link", { name: /View challenge rules/i })).toHaveAttribute(
      "href",
      "/rules",
    );

    expect(screen.getByRole("heading", { name: /Beyond the 30 days/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Learn about the reward/i })).toHaveAttribute(
      "href",
      "/#beyond-30-days",
    );

    const images = screen.getAllByRole("img");
    expect(images).toHaveLength(6);
    for (const img of images) {
      expect(img.getAttribute("src")).toBeTruthy();
    }
  });
});
