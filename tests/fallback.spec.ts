/**
 * Supabase configured but unreachable → local-only mode with a banner.
 * Run with: PORT=5174 VITE_SUPABASE_URL=http://127.0.0.1:9 VITE_SUPABASE_ANON_KEY=x npx playwright test tests/fallback.spec.ts
 */
import { test, expect } from "@playwright/test";

test("falls back to local-only mode with a clear banner", async ({ page }) => {
  test.skip(!process.env.VITE_SUPABASE_URL, "needs an unreachable VITE_SUPABASE_URL");
  await page.goto("/#/cafe");
  await expect(page.getByText("Local-only mode.")).toBeVisible({ timeout: 15000 });
  await expect(page.getByText("Supabase isn't reachable")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Incoming requests" })).toBeVisible();
});
