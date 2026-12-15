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

    const routes = ["/", "/about", "/how-it-works", "/rules", "/faq", "/privacy", "/terms", "/contact", "/status"];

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

  test("complete student onboarding, goal setup, and role isolation flow (when dev API is running)", async ({
    page,
  }) => {
    const health = await page.request.get("/api/health").catch(() => null);
    test.skip(!health || !health.ok(), "Skipping full-stack E2E because local Worker API is not running.");

    await page.goto("/register");
    const emailInput = page.getByLabel("Email address");
    if (await emailInput.isVisible()) {
      const unique = `e2e_${Date.now()}@sbce.ac.in`;
      await emailInput.fill(unique);
      await page.getByRole("button", { name: /Continue \(Dev Session\)/i }).click();
      await expect(page).toHaveURL(/\/onboarding/);

      await page.getByLabel("Full name").fill("E2E Student");
      await page.getByLabel("Department").click();
      await page.getByRole("option").first().click();
      await page.getByLabel("Class or Division").click();
      await page.getByRole("option").first().click();
      await page.getByRole("button", { name: /Continue/i }).click();

      await page.getByLabel(/µ-ID/i).fill(`e2e_${Date.now()}@mulearn`);
      await page.getByLabel(/LinkedIn Profile URL/i).fill("https://www.linkedin.com/in/e2e-student");
      await page.getByRole("button", { name: /Continue/i }).click();
      await page.getByRole("button", { name: /Continue/i }).click();

      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: /Complete Registration/i }).click();
      await expect(page).toHaveURL(/\/student\/goal/);

      // Attempt accessing /admin/dashboard as student -> must be denied
      await page.goto("/admin/dashboard");
      await expect(page.getByText(/Administrator access required/i)).toBeVisible();
    }
  });
});
