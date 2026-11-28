import { test, expect } from "@playwright/test";

const shots = [
  { name: "employee-390", path: "/#/employee", viewport: { width: 390, height: 844 }, full: true },
  { name: "employee-360", path: "/#/employee", viewport: { width: 360, height: 740 }, full: true },
  { name: "cafe-1440", path: "/#/cafe", viewport: { width: 1440, height: 900 }, full: true },
  { name: "employer-1440", path: "/#/employer", viewport: { width: 1440, height: 900 }, full: true },
  { name: "presenter-1440", path: "/#/presenter", viewport: { width: 1440, height: 900 }, full: false },
];

for (const s of shots) {
  test(`screenshot ${s.name}`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: s.viewport, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    await page.goto(s.path);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(600);
    await page.screenshot({ path: `screenshots/${s.name}.png`, fullPage: s.full });
    // No horizontal scroll.
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await ctx.close();
  });
}
