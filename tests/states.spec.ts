/** Screenshots of the key mid-demo moments, for design review. */
import { test, expect } from "@playwright/test";

test("screenshot demo states", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const employer = await ctx.newPage();
  await employer.goto("/#/employer");
  const cafe = await ctx.newPage();
  await cafe.goto("/#/cafe");
  const employee = await ctx.newPage();
  await employee.setViewportSize({ width: 390, height: 844 });
  await employee.goto("/#/employee");
  await expect(employee.getByRole("heading", { name: "No seats booked yet" })).toBeVisible();

  await employer.getByRole("button", { name: /Request seat/ }).click();
  await expect(cafe.getByTestId("request")).toHaveCount(1);
  await cafe.waitForTimeout(300);
  await cafe.screenshot({ path: "screenshots/state-cafe-request.png" });
  await employee.screenshot({ path: "screenshots/state-employee-requested.png" });
  await employer.screenshot({ path: "screenshots/state-employer-requested.png" });

  await cafe.getByTestId("request").filter({ hasText: "Alex Morgan" }).getByRole("button", { name: "Approve" }).click();
  await expect(employee.getByText("is confirmed")).toBeVisible();
  await employee.waitForTimeout(400);
  await employee.screenshot({ path: "screenshots/state-employee-confirmed.png" });
  await employee.screenshot({ path: "screenshots/state-employee-confirmed-full.png", fullPage: true });

  const row = cafe.getByTestId("today-row").filter({ hasText: "Alex Morgan" });
  await row.getByRole("button", { name: "Scan QR" }).click();
  await cafe.waitForTimeout(400);
  await cafe.screenshot({ path: "screenshots/state-cafe-scanning.png" });
  await expect(cafe.getByRole("heading", { name: /checked in/ })).toBeVisible();
  await cafe.screenshot({ path: "screenshots/state-cafe-checked-in.png" });
  await cafe.waitForTimeout(1800);
  await cafe.screenshot({ path: "screenshots/state-cafe-after.png" });

  // Decline state
  await employer.getByRole("button", { name: "3h", exact: true }).click();
  await employer.getByRole("button", { name: /Request seat/ }).click();
  await cafe.getByTestId("request").filter({ hasText: "Alex Morgan" }).getByRole("button", { name: "Decline" }).click();
  await expect(employee.getByRole("heading", { name: /Not available/ })).toBeVisible();
  await employee.waitForTimeout(300);
  await employee.screenshot({ path: "screenshots/state-employee-declined.png", fullPage: true });
  // Nothing may poke out past the phone's edge (overflow-x: hidden would otherwise hide it).
  const wide = await employee.evaluate(() =>
    [...document.querySelectorAll(".emp-main *:not(svg *)")].filter((el) => el.getBoundingClientRect().right > window.innerWidth + 1).map((el) => `${el.tagName}.${el.getAttribute("class")}`),
  );
  expect(wide).toEqual([]);
  await employer.screenshot({ path: "screenshots/state-employer-after.png", fullPage: true });
  await ctx.close();
});
