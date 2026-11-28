/** Contrast of the design tokens and keyboard operation of the main controls. */
import { test, expect } from "@playwright/test";

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

const pairs: [string, string, string][] = [
  ["body on cream", "#4A3B32", "#F7F3EC"],
  ["body on card", "#4A3B32", "#FBF8F3"],
  ["muted on cream", "#6B5B50", "#F7F3EC"],
  ["muted on oat", "#6B5B50", "#EFE7DA"],
  ["deep caramel on cream", "#A85A24", "#F7F3EC"],
  ["deep caramel on card", "#A85A24", "#FBF8F3"],
  ["espresso on caramel (primary button)", "#2A1F1A", "#C8743A"],
  ["cream on espresso", "#F7F3EC", "#2A1F1A"],
  ["cream-muted on espresso", "#D9CFC2", "#2A1F1A"],
  ["cream-muted on espresso-soft", "#D9CFC2", "#3A2D26"],
  ["confirmed pill", "#3E6B48", "#E4ECDF"],
  ["checked-in pill", "#FFFFFF", "#3E6B48"],
  ["awaiting pill", "#7A4F0E", "#F6E7C9"],
  ["declined pill", "#943726", "#F4DFD8"],
  ["lapsed pill", "#943726", "#F7F3EC"],
  ["white on declined banner", "#FFFFFF", "#943726"],
];

test("token colour pairs meet 4.5:1", () => {
  for (const [name, fg, bg] of pairs) {
    const r = ratio(fg, bg);
    console.log(`${name.padEnd(38)} ${r.toFixed(2)}:1`);
    expect(r, name).toBeGreaterThanOrEqual(4.5);
  }
});

test("employer → café flow works from the keyboard with visible focus", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const employer = await ctx.newPage();
  await employer.goto("/#/employer");
  const cafe = await ctx.newPage();
  await cafe.goto("/#/cafe");

  const submit = employer.getByRole("button", { name: /Request seat/ });
  await submit.focus();
  await expect(submit).toBeFocused();
  await employer.keyboard.press("Enter");

  const approve = cafe.getByTestId("request").filter({ hasText: "Alex Morgan" }).getByRole("button", { name: "Approve" });
  await expect(approve).toBeVisible();
  // Tab through the page until Approve has focus.
  for (let i = 0; i < 40 && !(await approve.evaluate((el) => el === document.activeElement)); i++) await cafe.keyboard.press("Tab");
  await expect(approve).toBeFocused();
  const ring = await approve.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(ring).not.toBe("none");
  await cafe.keyboard.press("Enter");
  await expect(cafe.getByTestId("today-row").filter({ hasText: "Alex Morgan" }).getByText("Confirmed")).toBeVisible();
  await ctx.close();
});

test("the Quiet Hours logo returns home from the bottom of every page", async ({ page }) => {
  for (const viewport of [{ width: 375, height: 600 }, { width: 1440, height: 600 }]) {
    await page.setViewportSize(viewport);
    for (const route of ["presenter", "employer", "cafe", "employee"]) {
      await page.goto(`/#/${route}`);
      await expect(page.getByRole("main")).toBeVisible();
      const logo = page.getByRole("link", { name: "Quiet Hours home" });
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await expect(logo).toBeInViewport({ ratio: 1 });
      await logo.click();
      await expect(page).toHaveURL(/#\/presenter$/);
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
    }
  }
});
