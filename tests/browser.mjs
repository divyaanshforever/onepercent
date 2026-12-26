import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch();
try {
  const p = await browser.newPage({ viewport: { width: 1360, height: 940 } });
  p.setDefaultTimeout(12000);
  await p.clock.setFixedTime(new Date("2026-12-25T12:00:00Z"));
  await p.emulateMedia({ colorScheme: "light" });
  const errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e);
  });
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 200));
  });
  await p.goto("http://127.0.0.1:" + (Number(process.env.DEMO_PORT) || 3210));
  const btn = (name) => p.getByRole("button", { name, exact: true }).first();
  const click = async (name) => btn(name).click();
  const field = (name) => p.locator('[name="' + name + '"]').first();
  await p.waitForTimeout(1800);
  await p.screenshot({ path: "/tmp/forma.png" });
  assert.match(await p.title(), /^OnePercent/);
  await click("Dark mode");
  await p.reload();
  await btn("Light mode").waitFor();
  assert.equal(await p.locator("html").getAttribute("data-theme"), "dark");
  await p.waitForTimeout(1100);
  await p.screenshot({ path: "/tmp/onepercent-dark.png", fullPage: true });
  await p.setViewportSize({ width: 375, height: 812 });
  await p.locator(".mobile .theme-toggle").click();
  assert.equal(await p.locator("html").getAttribute("data-theme"), "light");
  await p.setViewportSize({ width: 1360, height: 940 });
  await click("Log weight");
  await field("weight").fill("75.6");
  await click("Save");
  await p.reload();
  await p.getByText("75.6", { exact: false }).first().waitFor();
  await click("Log meal");
  await field("name").fill("Five eggs");
  await field("Calories").fill("350");
  await click("Save");
  await click("Nutrition");
  await p.getByText("Five eggs × 1").click();
  await field("qty").fill("0.6");
  await click("Save");
  await p.getByText("Five eggs × 0.6").waitFor();
  await click("Overview");
  await click("Start workout");
  await p.locator(".exercise summary").first().click();
  await field("targetWeight").fill("42.5");
  await field("step").fill("2.5");
  await click("Save target");
  await p.reload();
  await click("Workouts");
  await p
    .locator(".exercise summary")
    .first()
    .filter({ hasText: "42.5" })
    .waitFor();
  await p.locator(".exercise summary").first().click();
  assert.equal(await field("step").inputValue(), "2.5");
  await click("Log set");
  await p.reload();
  await click("Workouts");
  await p.getByText("Set 1").first().waitFor();
  await click("Finish workout");
  await click("Weekly split");
  await click("Save weekly split");
  await click("Monthly review");
  await p.getByText("Daily completion").waitFor();
  await click("Overview");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.waitForTimeout(1100);
  await p.screenshot({ path: "/tmp/forma-mobile.png", fullPage: true });
  for (const name of ["Food", "Train", "Review", "Home"]) {
    await click(name);
    await p.waitForTimeout(400);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      name,
    );
  }
  await click("Open menu");
  await click("Settings");
  p.once("dialog", (d) => d.accept());
  await click("Start fresh");
  await field("name").fill("Taylor");
  await field("weight").fill("62");
  await field("target").fill("65");
  await click("Save");
  await p.getByText("Hello, Taylor").waitFor();
  await click("Food");
  await click("Add item");
  await field("name").fill("Eggs");
  await field("qty").fill("5");
  await field("Calories").fill("70");
  await click("Save");
  await p.locator("button.task").filter({ hasText: "Eggs" }).click();
  await p.getByText("Eggs × 5").click();
  await field("qty").fill("3");
  await click("Save");
  await p.getByText("Eggs × 3").waitFor();
  await p.getByText("210 kcal", { exact: false }).first().waitFor();
  await p.locator("button.task").filter({ hasText: "Eggs" }).click();
  await p.getByText("No meals logged for this day.").waitFor();
  await click("Train");
  await click("Weekly split");
  await p.getByPlaceholder("Find exercise or muscle group").fill("hack squat");
  await p.getByLabel("Muscle-growth tier").selectOption("S");
  await p
    .locator(".library button")
    .filter({ hasText: "Hack squat" })
    .filter({ hasText: "Quadriceps" })
    .filter({ hasText: "Glutes" })
    .waitFor();
  await p.getByLabel("Muscle-growth tier").selectOption("All");
  await p.getByPlaceholder("Find exercise or muscle group").fill("squat");
  await p
    .locator(".library")
    .getByText("Back squat", { exact: false })
    .first()
    .click();
  await click("Save weekly split");
  await click("Weekly split");
  await p
    .getByRole("dialog")
    .getByText("Back squat", { exact: true })
    .waitFor();
  await click("Close");
  // Seed only this browser's local demo with two successful bench sessions.
  await p.evaluate(() => {
    const d = JSON.parse(localStorage.getItem("forma-v1"));
    const move = "Barbell bench press";
    const z = {
      name: "Bench session",
      moves: [move],
      notes: {},
      until: 0,
      done: true,
      sets: {
        [move]: [
          [40, 8],
          [40, 8],
          [40, 8],
        ],
      },
      targets: { [move]: { weight: 40, reps: 8, sets: 3 } },
    };
    d.sessions = {
      "2026-12-20": z,
      "2026-12-23": z,
      "2026-12-25": { ...z, done: false, targets: {}, sets: {} },
    };
    localStorage.setItem("forma-v1", JSON.stringify(d));
  });
  await p.goto(new URL("/?view=workouts", p.url()).href);
  await click("Train");
  await p.getByText(/Enter the next available weight/).waitFor();
  await field("targetWeight").fill("42.5");
  await click("Save target");
  await p.reload();
  await click("Train");
  await p.locator(".exercise summary").filter({ hasText: "42.5" }).click();
  assert.equal(await field("step").inputValue(), "2.5");
  await click("Log set");
  await p
    .locator(".muscle-list")
    .getByText("Chest", { exact: false })
    .first()
    .waitFor();
  await p.getByLabel("Exercise to add").selectOption("Hack squat");
  await click("Add exercise");
  await p
    .locator(".exercise")
    .filter({ hasText: "Hack squat" })
    .getByText("Log set")
    .click();
  await p.locator(".muscle-list").getByText(/Quads/).waitFor();
  p.once("dialog", (dialog) => dialog.dismiss());
  await click("Remove Hack squat");
  await p.locator(".muscle-list").getByText(/Quads/).waitFor();
  p.once("dialog", (dialog) => dialog.accept());
  await click("Remove Hack squat");
  await p
    .locator(".muscle-list")
    .getByText(/Quads/)
    .waitFor({ state: "hidden" });
  await click("Rest this day");
  await p.reload();
  await click("Home");
  await click("Restore workout");
  await click("Resume workout");
  await p.getByText("Set 1").first().waitFor();
  assert.equal(await btn("Remove Hack squat").count(), 0);
  await click("Weekly split");
  p.once("dialog", (dialog) => dialog.accept());
  await click("Set as rest day");
  await click("Save weekly split");
  await click("Weekly split");
  await btn("Rest day selected").waitFor();
  await click("Close");
  assert.equal(errors.length, 0);
  console.log("Browser tests passed");
} finally {
  await browser.close();
}
