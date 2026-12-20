import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { HomeNavbar } from "@/components/home/HomeNavbar";
import { InteractiveHeroMu } from "@/components/home/InteractiveHeroMu";
import { InteractiveDailyCalendar } from "@/components/home/InteractiveDailyCalendar";
import { InteractiveProgressCalendar } from "@/components/home/InteractiveProgressCalendar";
import { InteractiveGoalTarget } from "@/components/home/InteractiveGoalTarget";

describe("Home Page micro-interactions", () => {
  it("supports Hero 3D µ click and keyboard bounce interactions", () => {
    render(<InteractiveHeroMu />);
    const muButton = screen.getByRole("button", {
      name: /Interactive 3D µMENT icon/i,
    });
    expect(screen.getByAltText("Glossy inflated 3D purple µ symbol")).toBeInTheDocument();

    fireEvent.click(muButton);
    fireEvent.keyDown(muButton, { key: "Enter" });
    fireEvent.keyDown(muButton, { key: " " });
  });

  it("toggles all 6 Daily Submission calendar day tiles locally without network requests", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(<InteractiveDailyCalendar />);

    // Tiles 1-5 start empty; Tile 6 starts checked matching the reference illustration
    for (let day = 1; day <= 5; day += 1) {
      const tile = screen.getByRole("button", { name: `Toggle check on Day ${day} tile` });
      expect(tile).toHaveAttribute("aria-pressed", "false");
      fireEvent.click(tile);
      expect(tile).toHaveAttribute("aria-pressed", "true");
    }

    const day6 = screen.getByRole("button", { name: "Toggle check on Day 6 tile" });
    expect(day6).toHaveAttribute("aria-pressed", "true");

    // Toggle Day 6 back to empty and re-check all 6
    fireEvent.click(day6);
    expect(day6).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(day6);
    expect(day6).toHaveAttribute("aria-pressed", "true");

    // Toggle Day 1 back to empty
    const day1 = screen.getByRole("button", { name: "Toggle check on Day 1 tile" });
    fireEvent.click(day1);
    expect(day1).toHaveAttribute("aria-pressed", "false");

    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("toggles Progress Calendar individual tiles between original and checked states", () => {
    render(<InteractiveProgressCalendar />);

    const day1 = screen.getByRole("button", { name: "Toggle Calendar day 1" });
    expect(day1).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(day1);
    expect(day1).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(day1);
    expect(day1).toHaveAttribute("aria-pressed", "false");

    const centerTile = screen.getByRole("button", {
      name: /Toggle center featured calendar tile/i,
    });
    expect(centerTile).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(centerTile);
    expect(centerTile).toHaveAttribute("aria-pressed", "false");
  });

  it("launches and replays Goal Tracking arrow impact animation on repeated clicks", () => {
    const { container } = render(<InteractiveGoalTarget />);
    const targetBtn = screen.getByRole("button", {
      name: /Interactive 3D goal target/i,
    });
    const imgs = container.querySelectorAll("img");
    expect(imgs).toHaveLength(2);
    expect(imgs[0]?.getAttribute("src")).toContain("goal-target-board");
    expect(imgs[1]?.getAttribute("src")).toContain("goal-target-arrow");

    fireEvent.click(targetBtn);
    fireEvent.click(targetBtn);
    fireEvent.keyDown(targetBtn, { key: "Enter" });
  });

  it("renders sliding active navigation pill in HomeNavbar", () => {
    render(
      <MemoryRouter>
        <HomeNavbar isAuthenticated={false} portalPath="/student/dashboard" />
      </MemoryRouter>,
    );

    const challengeLink = screen.getByRole("link", { name: "Challenge" });
    fireEvent.click(challengeLink);
    expect(challengeLink.className).toContain("text-[#181322]");
  });
});
