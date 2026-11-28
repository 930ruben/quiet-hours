/**
 * Runs the live demo flow across the Employer, Café and Employee apps.
 *
 * Local-only mode (default, no Supabase): three tabs in one browser context, synced by
 * BroadcastChannel/localStorage (separate contexts can't share those by design).
 *
 * Live mode: `QH_LIVE=1 npx playwright test tests/demo-flow.spec.ts` with VITE_SUPABASE_* in .env.
 * Each app then runs in its own browser context, like three different devices.
 */
import { test, expect, type Browser, type Page } from "@playwright/test";

const LIVE = !!process.env.QH_LIVE;

async function openApps(browser: Browser) {
  const make = async (path: string, viewport: { width: number; height: number }) => {
    const ctx = await browser.newContext({ viewport });
    const page = await ctx.newPage();
    await page.goto(path);
    return page;
  };
  if (LIVE) {
    const log = (name: string, page: Page) =>
      page.on("console", (m) => /realtime|channel|error/i.test(m.text()) && console.log(`[${name}] ${m.text()}`));
    void log;
    const employer = await make("/#/employer", { width: 1440, height: 900 });
    const cafe = await make("/#/cafe", { width: 1440, height: 900 });
    const employee = await make("/#/employee", { width: 390, height: 844 });
    return { employer, cafe, employee };
  }
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const employer = await ctx.newPage();
  await employer.goto("/#/employer");
  const cafe = await ctx.newPage();
  await cafe.goto("/#/cafe");
  const employee = await ctx.newPage();
  await employee.setViewportSize({ width: 390, height: 844 });
  await employee.goto("/#/employee");
  return { employer, cafe, employee };
}

async function reset(page: Page) {
  const btn = page.getByTestId("reset");
  await btn.click();
  await btn.click();
  await expect(btn).toContainText("Demo reset");
}

async function bookAlex(employer: Page, cafe = "The Wren") {
  await expect(employer.getByRole("heading", { name: "Book a seat" })).toBeVisible();
  await employer.getByLabel("Café", { exact: true }).selectOption({ label: cafe });
  await employer.getByLabel("Day", { exact: true }).selectOption({ label: "Today" });
  await employer.getByLabel("Duration").selectOption("2");
  await employer.getByLabel("Start time").selectOption("14:00");
  await employer.getByRole("button", { name: /Request seat|Book seat/ }).click();
}

const alexRow = (cafe: Page) => cafe.getByTestId("request").filter({ hasText: "Alex Morgan" });

test.describe.configure({ mode: "serial" });

test("happy path: book → approve → banner → check in → employer sees it", async ({ browser }) => {
  const { employer, cafe, employee } = await openApps(browser);
  await reset(employer);

  // 1. Employee starts empty with credits showing.
  await expect(employee.getByRole("heading", { name: "No seats booked yet" })).toBeVisible();
  await expect(employee.getByText("café visits left in")).toBeVisible();
  const creditsBefore = Number((await employee.locator(".emp-credits .display").innerText()).split(" ")[0]);

  // Café earnings before.
  const todayBefore = await cafe.locator(".cafe-hero-stats dd").first().innerText();

  // 2. Employer books Alex at The Wren, 14:00, 2h.
  await bookAlex(employer);
  const empRow = employer.getByTestId("employer-row").filter({ hasText: "Alex Morgan" });
  await expect(empRow.getByText("Awaiting approval")).toBeVisible();

  // Employee sees the pending booking.
  await expect(employee.getByText("Waiting for The Wren to confirm")).toBeVisible();

  // 3. Café sees the request, highlighted, and approves.
  await expect(alexRow(cafe)).toBeVisible();
  await expect(alexRow(cafe).getByText("New")).toBeVisible();
  await alexRow(cafe).getByRole("button", { name: "Approve" }).click();

  // 4. Employee banner + full booking card with QR.
  await expect(employee.getByText("Your seat at The Wren is confirmed")).toBeVisible();
  const ticket = employee.locator(".ticket");
  await expect(ticket.getByRole("heading", { name: "The Wren" })).toBeVisible();
  await expect(ticket.getByText("14 Saddler Street, Durham DH1 3NP")).toBeVisible();
  await expect(ticket.getByText("14:00–16:00")).toBeVisible();
  await expect(ticket.getByRole("img", { name: /Map of Saddler Street/ })).toBeVisible();
  await expect(ticket.getByText("A seat for 2 hours")).toBeVisible();
  await expect(ticket.locator("svg[role=img] title", { hasText: /Check-in code/ })).toHaveCount(1);
  await expect(employee.locator(".emp-credits .display")).toContainText(String(creditsBefore - 1));
  await employee.getByRole("button", { name: "On my way" }).click();
  await expect(employee.getByText("knows you're on your way")).toBeVisible();

  // 5. Café: pending visit, scan QR, earnings count up.
  await expect(cafe.getByTestId("pending")).toContainText("confirmed, pending visit");
  const row = cafe.getByTestId("today-row").filter({ hasText: "Alex Morgan" });
  await expect(row.getByText("On the way")).toBeVisible();
  await row.getByRole("button", { name: "Scan QR" }).click();
  await expect(cafe.getByRole("heading", { name: "Alex Morgan is checked in" })).toBeVisible();
  await expect(row.getByText("Checked in")).toBeVisible();
  await expect(cafe.locator(".cafe-hero-stats dd").first()).not.toHaveText(todayBefore);

  // 6. Employer sees checked in.
  await expect(empRow.getByText("Checked in")).toBeVisible();
  await expect(employee.getByText("You're checked in").first()).toBeVisible();
});

test("decline → employee offered Prebends → one tap books it", async ({ browser }) => {
  const { employer, cafe, employee } = await openApps(browser);
  await reset(employer);
  await expect(employee.getByRole("heading", { name: "No seats booked yet" })).toBeVisible();

  await bookAlex(employer);
  await expect(alexRow(cafe)).toBeVisible();
  await alexRow(cafe).getByRole("button", { name: "Decline" }).click();

  await expect(employee.getByRole("heading", { name: "Not available at The Wren" })).toBeVisible();
  await expect(employee.getByText("Prebends Coffee House", { exact: true }).first()).toBeVisible();
  await employee.getByRole("button", { name: /Book Prebends Coffee House/ }).click();

  // Prebends auto-approves during quiet hours.
  await expect(employee.locator(".ticket").getByRole("heading", { name: "Prebends Coffee House" })).toBeVisible();
  await expect(employee.locator(".ticket").getByText("Confirmed")).toBeVisible();
  await expect(employer.getByTestId("employer-row").filter({ hasText: "Prebends" }).filter({ hasText: "Alex Morgan" }).getByText("Confirmed")).toBeVisible();
  await expect(employer.getByTestId("employer-row").filter({ hasText: "The Wren" }).filter({ hasText: "Alex Morgan" }).getByText("Declined")).toBeVisible();
});

test("no-show lapses the booking and adds the fee", async ({ browser }) => {
  const { employer, cafe, employee } = await openApps(browser);
  await reset(employer);
  await bookAlex(employer);
  await alexRow(cafe).getByRole("button", { name: "Approve" }).click();
  await expect(employee.getByText("Show this at the counter")).toBeVisible();

  const todayBefore = await cafe.locator(".cafe-hero-stats dd").first().innerText();
  const row = cafe.getByTestId("today-row").filter({ hasText: "Alex Morgan" });
  await row.getByRole("button", { name: "No-show" }).click();
  await expect(row.getByText("Lapsed")).toBeVisible();
  await expect(row.getByText("No-show fee £1.50")).toBeVisible();
  await expect(cafe.locator(".cafe-hero-stats dd").first()).not.toHaveText(todayBefore);
  await expect(employer.getByTestId("employer-row").filter({ hasText: "Alex Morgan" }).getByText("Lapsed")).toBeVisible();
  // The seat goes back: the employee no longer has an upcoming booking.
  await expect(employee.getByRole("heading", { name: "No seats booked yet" })).toBeVisible();
});

test("reset restores the seed on every app", async ({ browser }) => {
  const { employer, cafe, employee } = await openApps(browser);
  await bookAlex(employer);
  await expect(alexRow(cafe)).toBeVisible();
  await reset(cafe);
  await expect(alexRow(cafe)).toHaveCount(0);
  await expect(employee.getByRole("heading", { name: "No seats booked yet" })).toBeVisible();
  await expect(employer.getByTestId("employer-row").filter({ hasText: "Alex Morgan" })).toHaveCount(0);
});
