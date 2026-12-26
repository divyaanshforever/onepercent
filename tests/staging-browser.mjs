import { chromium } from "playwright";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { fresh, shift, today } from "../lib/model.ts";
process.loadEnvFile(".env.staging.local");
process.loadEnvFile(".env.op-fixture");
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.match(
  process.env.OP_TEST_PROJECT_REF || "",
  /^[a-z0-9]{20}$/,
  "Set OP_TEST_PROJECT_REF to the isolated project ID",
);
assert.equal(
  url,
  "https://" + process.env.OP_TEST_PROJECT_REF + ".supabase.co",
);
const api = createClient(
  url,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } },
);
const email = "op-adult@example.invalid",
  password = process.env.OP_ADULT;
const { data: auth, error } = await api.auth.signInWithPassword({
  email,
  password,
});
if (error) throw Error(error.message);
const get = async () => {
  const { error, data } = await api
    .from("journals")
    .select("*")
    .eq("owner", auth.user.id)
    .maybeSingle();
  if (error) throw Error(error.message);
  return data;
};
const row = await get(),
  t = today("UTC"),
  end = shift(t, -((new Date(t).getUTCDay() + 6) % 7) - 1);
if (!row) {
  const body = fresh("UTC"),
    start = shift(end, -20);
  body.name = "Synthetic adult";
  body.plans[0].since = start;
  body.goals[0].since = start;
  body.goals[0].targets = [2600, 100, 340, 80, 32];
  body.goals[0].start = 70;
  body.weights = { [shift(end, -7)]: 70, [end]: 70.1 };
  body.nutrition = {
    heights: { [start]: 175 },
    sex: "M",
    activity: 1,
    pace: "gradual",
    eligible: true,
  };
  body.finished = {};
  for (let i = 0; i < 7; i++) {
    const key = shift(end, -i);
    body.meals[key] = [
      {
        id: "fixture",
        name: "Daily test data",
        qty: 1,
        mac: [2550, 110, 350, 80, 32],
      },
    ];
    body.finished[key] = { time: key + "T23:00:00.000Z", revision: 0 };
  }
  const { error } = await api.from("journals").insert({ body });
  if (error) throw Error(error.message);
}
const browser = await chromium.launch();
const origin = "https://onepercent.test",
  root = resolve("test-results/op-stage");
const page = await browser.newPage({
  timezoneId: "UTC",
  viewport: { width: 390, height: 844 },
  colorScheme: "dark",
  reducedMotion: "reduce",
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(12000);
try {
  await page.route("**/*", async (r) => {
    const u = new URL(r.request().url());
    if (u.origin === url) return r.continue();
    if (u.origin !== origin) return r.abort();
    const path = resolve(
      root,
      "." + (u.pathname === "/" ? "/index.html" : u.pathname),
    );
    if (!path.startsWith(root + "/")) return r.abort();
    try {
      await r.fulfill({ path });
    } catch {
      await r.abort();
    }
  });
  await page.goto(origin + "/?view=goals");
  await page.locator("[name=email]").fill(email);
  await page.locator("[name=password]").fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByText("Weekly review", { exact: true }).waitFor();
  if (!row?.body.coachHistory?.[end]) {
    await page.getByText("7/7 complete days").waitFor();
    const before = await get();
    assert.equal(before.body.goals.length, 1);
    await page.getByRole("button", { name: "Accept targets" }).click();
    await page.getByText("Review complete.").waitFor();
    const after = await get();
    assert.deepEqual(after.body.goals[0], before.body.goals[0]);
    assert.equal(after.body.goals[1].since, t);
    assert.equal(after.revision, before.revision + 1);
    assert.equal(after.body.coachHistory[end].action, "Accepted");
  }
  await page.reload();
  await page.getByText("Review complete.").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Accept targets" }).count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Staging sign-in, full weekly review, previous target retention, revision and reload passed.",
  );
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-320));
  throw e;
} finally {
  await browser.close();
  await api.auth.signOut({ scope: "local" });
}
