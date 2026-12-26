import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage({
    viewport: { width: 1360, height: 940 },
    colorScheme: "light",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const click = async (name) => button(name).click();
  await p.goto("http://127.0.0.1:" + (Number(process.env.DEMO_PORT) || 3210));
  await p.locator(".week-strip").waitFor();
  await p.waitForTimeout(900);
  await p.screenshot({ path: "/tmp/onepercent-dashboard.png", fullPage: true });
  assert.equal(await p.locator(".weekday").count(), 7);
  assert(
    await p
      .locator(".day-ring svg:first-child")
      .evaluateAll((nodes) =>
        nodes.every(
          (n) => getComputedStyle(n).backgroundColor === "rgba(0, 0, 0, 0)",
        ),
      ),
  );
  await click("Remaining");
  assert.equal(await p.locator("button.task.complete").count(), 0);
  await click("Show all");
  await click("Previous week");
  await p.locator(".weekday").nth(2).click();
  const selected = await p.locator("input[type=date]").inputValue();
  await click("Open Nutrition");
  assert.equal(await p.locator("input[type=date]").inputValue(), selected);
  await p.reload();
  await p.getByRole("heading", { name: "Food log" }).waitFor();
  assert.equal(await p.locator("input[type=date]").inputValue(), selected);
  await p.goBack();
  await p.locator(".week-strip").waitFor();
  assert.equal(await p.locator("input[type=date]").inputValue(), selected);
  await click("Today");
  await click("Quick log");
  await p.locator("[role=dialog]").waitFor();
  assert(
    await p.evaluate(() => !!document.activeElement.closest("[role=dialog]")),
  );
  await p.keyboard.press("Escape");
  await p.locator("[role=dialog]").waitFor({ state: "hidden" });
  await click("Body weight");
  await p.getByText("Next weigh-in").waitFor();
  await click("7D");
  await click("Overview");
  await p.emulateMedia({ reducedMotion: "reduce" });
  for (const width of [1024, 768, 390, 320]) {
    await p.setViewportSize({ width, height: 840 });
    await p.waitForTimeout(400);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
    if (width === 390) {
      await p.locator(".mobile .theme-toggle").click();
      await p.screenshot({ path: "/tmp/onepercent-phone.png" });
      await p.locator("footer .add").click();
      await p.locator(".quick-item").first().click();
      await p.getByRole("dialog", { name: "Weight" }).waitFor();
      await click("Close");
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Weekly progress, daily context, filters, browser history, keyboard, motion settings and responsive checks passed.",
  );
} finally {
  await browser.close();
}
