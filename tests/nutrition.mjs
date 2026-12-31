// Production export with isolated account, storage and AI fixtures. No network.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { fresh, total } from "../lib/model.ts";
if (!process.env.NEXT_PUBLIC_SUPABASE_URL)
  process.loadEnvFile(".env.production.local");
const host = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).host;
const browser = await chromium.launch();
const p = await browser.newPage({ reducedMotion: "reduce", timezoneId: "UTC" });
const origin = "https://forma.test",
  day = "2027-02-28",
  user = {
    id: "00000000-0000-4000-8000-000000000001",
    email: "nutrition-test@example.invalid",
  };
let chatRequests = [],
  failChat = true;
let stage = 1,
  dob = "2000-01-01";
let body = fresh("UTC"),
  revision = 1,
  failScan = true,
  failSave = false,
  uploads = 0,
  removed = 0;
p.setDefaultTimeout(5500);
const click = (name) =>
  p.getByRole("button", { name, exact: true }).first().click();
const field = (name) => p.locator('[name="' + name + '"]').first();
const errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.clock.setFixedTime(new Date(day + "T12:00:00Z"));
  await p.addInitScript(
    ({ key, user }) =>
      localStorage.setItem(
        key,
        JSON.stringify({
          access_token: "test",
          refresh_token: "test",
          expires_at: 2200000000,
          user,
        }),
      ),
    { key: "sb-" + host.split(".")[0] + "-auth-token", user },
  );
  await p.route("**/*", async (r) => {
    const req = r.request(),
      url = new URL(req.url()),
      path = url.pathname;
    const json = (json, status = 200) => r.fulfill({ json, status });
    if (url.host === host) {
      if (path.endsWith("/op_profile"))
        return json({
          id: user.id,
          dob,
          role: "self",
          stage: req.postDataJSON().args.nutritionBeta === 1 ? stage : 0,
        });
      if (path.endsWith("/allow_member")) return json(true);
      if (path.endsWith("/user")) return json(user);
      if (path.includes("/storage/v1/object/")) {
        if (req.method() === "DELETE") {
          removed++;
          return json([]);
        }
        uploads++;
        return json({ Key: path });
      }
      if (path.endsWith("/journals")) {
        if (req.method() === "GET")
          return json(
            url.searchParams.has("revision") ? [] : [{ body, revision }],
          );
        if (failSave) return json({ message: "test failure" }, 409);
        body = req.postDataJSON().body;
        return json({ revision: ++revision });
      }
    }
    if (url.origin !== origin) return r.abort();
    if (path === "/api/ai" && req.postDataJSON().kind === "usage")
      return json({
        remaining: 18 - Math.max(0, chatRequests.length - 1),
        reserved: 2,
      });
    if (path === "/api/ai" && req.postDataJSON().kind === "chat") {
      assert.equal(req.postDataJSON().consent, true);
      chatRequests.push(JSON.parse(req.postDataJSON().text));
      if (failChat) {
        failChat = false;
        return json({ error: "Cloudflare unavailable" }, 503);
      }
      return json({ text: "A private coaching response." });
    }
    if (path === "/api/ai" && req.postDataJSON().kind === "goal") {
      assert.deepEqual(
        Object.keys(JSON.parse(req.postDataJSON().text)).sort(),
        ["activity", "goal"],
      );
      return json({ text: "Plan a regular training time." });
    }
    if (path === "/api/ai")
      return failScan
        ? json({ error: "Cloudflare scan failed" }, 503)
        : json({
            foods: [
              { name: "Egg", qty: 3, mac: [70, 6, 0, 5, 0] },
              {
                name: "Toast",
                qty: 2,
                items: "one slice",
                mac: [80, 3, 15, null, 2],
                micro: "Iron 1 mg",
              },
            ],
          });
    const file = resolve("out", "." + (path === "/" ? "/index.html" : path));
    if (!file.startsWith(resolve("out") + "/")) return r.abort();
    try {
      await r.fulfill({ path: file });
    } catch {
      await r.abort();
    }
  });
  await p.goto(origin);
  await field("name").fill("Taylor");
  await field("weight").fill("70");
  await click("Save");
  await p.getByText("Hello, Taylor").waitFor();
  assert.equal(body.goals[0].target, 0);
  for (const [cadence, next] of [
    ["Daily", "Mar 1"],
    ["Weekly", "Mar 7"],
    ["Monthly", "Mar 31"],
  ]) {
    for (const dir of [-1, 1]) {
      body.plans[0].since = body.goals[0].since = "2027-01-31";
      body.plans[0].cadence = cadence;
      body.goals[0].kind = dir > 0 ? "Gain weight" : "Lean down";
      body.goals[0].target = 70 + dir * 10;
      body.weights = { "2027-01-31": 70, "2027-02-24": 70 + dir };
      await p.goto(origin + "/?view=weight");
      await p.getByText("Next weigh-in").waitFor();
      const due = p.locator(".weight-stats strong").last();
      assert.equal(await due.textContent(), "Today");
      for (const n of [2, 3]) {
        await click("Log weight");
        await field("weight").fill(String(70 + n * dir));
        await click("Save");
        await p
          .getByText(n * 10 + "% of weight change")
          .first()
          .waitFor();
        assert.equal(await due.textContent(), next);
        await p.locator(".plot .recharts-area-curve").first().waitFor();
        await p
          .getByLabel(
            "Weight trend, latest " + (70 + n * dir) + " kg on " + day,
          )
          .waitFor();
        assert.equal(body.weights[day], 70 + n * dir);
      }
    }
  }
  console.log("Optional target and six schedule/direction cases passed");
  await p.goto(origin + "/?view=goals");
  await click("Set up nutrition & BMI");
  await field("sex").selectOption("M");
  await field("cm").fill("170");
  await field("activity").selectOption("1");
  await field("eligible").check();
  await field("since").fill("2027-01-31");
  await click("Save profile");
  await p.getByText("Estimated maintenance").waitFor();
  await p.getByText(/Experimental estimates/).waitFor();
  assert.equal(await p.getByText(/Ask AI/).count(), 0);
  assert.equal(
    await p.getByRole("button", { name: "AI Coach", exact: true }).count(),
    0,
  );
  await click("Keep current targets");
  assert.equal(body.goals.at(-1).targets[0], 0);
  await click("Calculate my nutrition");
  assert.equal(await p.getByText("Weekly review", { exact: true }).count(), 0);
  const shown = (await p.locator(".target-row strong").allTextContents()).map(
    Number,
  );
  assert.equal(shown.length, 5);
  await click("Accept targets");
  await p.getByText(/Updated targets from/).waitFor();
  assert.deepEqual(body.goals.at(-1).targets, shown);
  dob = "2007-03-01";
  await p.reload();
  await p.getByText(/Estimates require age/).waitFor();
  assert.equal(await p.getByText("Calculate my nutrition").count(), 0);
  dob = "2007-02-28";
  await p.reload();
  await p.getByText("Calculate my nutrition").waitFor();
  dob = "2000-01-01";
  stage = 0;
  await p.reload();
  await p.getByText(/estimates are off/).waitFor();
  assert.equal(await p.getByText("Calculate my nutrition").count(), 0);
  stage = 2;
  await p.reload();
  await click("Calculate my nutrition");
  await click("Ask AI for habit tips using goal and activity");
  await p.getByText("Plan a regular training time.").waitFor();
  assert.doesNotMatch(await p.locator("body").innerText(), /groq|cloudflare/i);
  await click("Customize");
  await p.getByLabel("Custom Protein").fill("116");
  await click("Save custom targets");
  await p.getByText(/Updated targets from/).waitFor();
  assert.equal(body.goals.at(-1).targets[1], 116);
  assert.equal(body.goals[0].targets[1], 0);
  await p.goto(origin + "/?view=weight");
  await p.getByLabel(/BMI trend, latest/).waitFor();
  await p.setViewportSize({ width: 375, height: 812 });
  await p.goto(origin + "/?view=goals");
  await click("Calculate my nutrition");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await click("Open AI Coach");
  await p.getByText("18 requests left today").waitFor();
  const message = p.getByLabel("Message AI Coach");
  await message.fill("My private training question");
  await click("Send message");
  await p.getByText(/AI is unavailable/).waitFor();
  assert.equal(await message.inputValue(), "My private training question");
  assert.equal(chatRequests[0].journal, undefined);
  await p.getByLabel("Use my journal").check();
  await click("Send message");
  await p.getByText("17 requests left today").waitFor();
  assert.deepEqual(Object.keys(chatRequests[1].journal), ["Goal", "Training"]);
  await message.fill("Any other ideas?");
  await message.press("Enter");
  await p.getByText("16 requests left today").waitFor();
  assert.equal(chatRequests[2].recent.length, 1);
  await p.getByLabel("Use my journal").uncheck();
  await message.fill("Start over");
  await click("Send message");
  await p.getByText("15 requests left today").waitFor();
  assert.deepEqual(chatRequests[3].recent, []);
  assert.equal(chatRequests[3].journal, undefined);
  await click("Home");
  await click("Open AI Coach");
  await p.getByText("Start over", { exact: true }).waitFor();
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
  assert.doesNotMatch(
    await p.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
    /private training question|private coaching response/,
  );
  await p.reload();
  await p.getByText("What’s on your mind?").waitFor();
  assert.equal(await p.getByText("Start over").count(), 0);
  console.log(
    "Coach allowance, retry, opt-in context, follow-ups and session clearing passed",
  );
  const egg = {
    id: "eggs",
    name: "Eggs",
    type: "Food",
    qty: 5,
    mac: [70, 6, 0, 5, 0],
  };
  body.plans[0].habits = [egg];
  body.meals[day] = [{ ...egg, qty: 3 }];
  await p.goto(origin + "/?view=nutrition");
  await p.setViewportSize({ width: 375, height: 812 });
  const image = await p.locator(".nutritionCard").first().screenshot();
  async function scan() {
    await click("Add meal");
    await p.getByLabel("Meal photo").setInputFiles({
      name: "meal.png",
      mimeType: "image/png",
      buffer: image,
    });
    await p.getByAltText("Preview").waitFor();
    await click("Estimate with AI");
    if (failScan) {
      await p.getByText(/AI is unavailable/).waitFor();
      assert.doesNotMatch(
        await p.locator("body").innerText(),
        /groq|cloudflare/i,
      );
      failScan = false;
      await click("Estimate with AI");
    }
    await p.getByText("Review foods").waitFor();
    assert.equal(
      await p.getByLabel(/Add another serving of Egg/).isChecked(),
      false,
    );
    assert(
      await p
        .locator(".modal")
        .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
    );
  }
  await click("Confirm finished day");
  await p.getByText("Day confirmed").waitFor();
  await scan();
  await click("Close");
  assert.equal(total(body.meals[day])[0], 210);
  await scan();
  await p.locator("summary").last().click();
  await field("1-Calories").fill("85");
  await click("Save");
  await p
    .getByText(/Toast × 2/)
    .first()
    .waitFor();
  assert.equal(total(body.meals[day])[0], 380);
  assert.equal(uploads, 0);
  assert.equal(body.finished[day], undefined);
  await scan();
  await p.getByLabel(/Add another serving of Egg/).check();
  await p.getByLabel(/Add another serving of Toast/).check();
  await field("keep").check();
  failSave = true;
  await click("Save");
  await p.getByText(/Couldn’t save/).waitFor();
  assert.equal(removed, 1);
  assert.equal(total(body.meals[day])[0], 380);
  failSave = false;
  await click("Save");
  await p
    .getByText(/Egg × 3/)
    .first()
    .waitFor();
  assert.equal(total(body.meals[day])[0], 750);
  assert.equal(uploads, 2);
  assert.equal(body.plans[0].habits[0].qty, 5);
  await p.reload();
  await p
    .getByText(/Egg × 3/)
    .first()
    .waitFor();
  p.once("dialog", (d) => d.accept());
  await p.getByLabel("Delete meal").last().click();
  await p.getByLabel("View photo").nth(1).waitFor({ state: "hidden" });
  assert.equal(removed, 1);
  p.once("dialog", (d) => d.accept());
  await p.getByLabel("Delete meal").last().click();
  await p.getByText(/Egg × 3/).waitFor({ state: "hidden" });
  assert.equal(removed, 2);
  body.meals[day][0].photo = user.id + "/routine.jpg";
  await p.reload();
  await p.locator("button.task").filter({ hasText: "Eggs" }).click();
  await p.getByText(/Eggs × 3/).waitFor({ state: "hidden" });
  assert.equal(removed, 3);
  assert.equal(total(body.meals[day])[0], 170);
  body.goals = body.goals.slice(0, 1);
  body.plans[0].cadence = "Weekly";
  body.weights = { "2027-02-14": 70, "2027-02-21": 70.1 };
  for (let n = 15; n <= 21; n++) {
    const key = "2027-02-" + n;
    body.meals[key] = [{ ...egg, qty: 1, mac: [2560, 100, 350, 70, 30] }];
    body.finished[key] = { revision: 0 };
  }
  await p.goto(origin + "/?view=goals");
  await p.getByText("Estimated maintenance").waitFor();
  await p.locator(".coach form").screenshot({ path: "/tmp/op-coach.png" });
  await click("Review updated estimate");
  await click("Accept targets");
  await p.getByText("Review complete.").waitFor();
  assert.equal(body.coachHistory["2027-02-21"].action, "Accepted");
  await p.reload();
  await p.getByText("Review complete.").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Scan retry, cancellation, matches, corrections, photo choices, rollback, reload and cleanup passed",
  );
} catch (e) {
  console.log((await p.locator("body").innerText()).slice(-540), errors);
  throw e;
} finally {
  await browser.close();
}
