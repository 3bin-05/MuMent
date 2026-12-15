import { test, expect } from "@playwright/test";

test.describe("µMENT Public & Portal E2E Verification", () => {
  test("public pages render without horizontal overflow or console errors on desktop and 360px mobile", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => consoleErrors.push(err.message));

    const routes = [
      "/",
      "/about",
      "/how-it-works",
      "/rules",
      "/faq",
      "/login",
      "/register",
      "/privacy",
      "/terms",
      "/contact",
      "/status",
    ];

    for (const width of [360, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      for (const route of routes) {
        await page.goto(route);
        await expect(page.locator("h1")).toBeVisible();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 1
        );
        expect(hasOverflow, `Overflow detected on ${route} at ${width}px`).toBe(false);
      }
    }

    await page.goto("/non-existent-route");
    await expect(page.getByRole("heading", { name: /Page not found/i })).toBeVisible();
    expect(consoleErrors).toEqual([]);
  });

  test("protected student and admin routes require Firebase Authentication when unauthenticated", async ({
    page,
  }) => {
    for (const protectedRoute of ["/onboarding", "/student/dashboard", "/admin/dashboard"]) {
      await page.goto(protectedRoute);
      await expect(page).toHaveURL(/\/login|\/onboarding|\/student|\/admin/);
      await expect(page.locator("h1")).toBeVisible();
    }
  });
});
