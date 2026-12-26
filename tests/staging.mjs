// Dedicated synthetic accounts only. Never run against a personal journal.
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { scanFoods, fresh } from "../lib/model.ts";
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
const client = () =>
  createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const adult = client(),
  teen = client();
async function checked(response) {
  const { error, data } = await response;
  if (error) throw Error(error.message);
  return data;
}
const call = (db, action, args = {}) =>
  checked(db.rpc("op_profile", { action, args }));
const login = async (db, who) =>
  checked(
    db.auth.signInWithPassword({
      email: "op-" + who + "@example.invalid",
      password: process.env["OP_" + who.toUpperCase()],
    }),
  );
const a = await login(adult, "adult"),
  b = await login(teen, "teen");
let profile = await call(adult, "info");
if (!profile.dob)
  profile = await call(adult, "register", { dob: "1996-04-10", zone: "UTC" });
assert.equal(profile.stage, 2);
assert(profile.family);
let child = (await call(adult, "family")).find(
  (x) => x.name === "Synthetic teen",
);
const id =
  child?.id ||
  (await call(adult, "create", {
    name: "Synthetic teen",
    dob: new Date(new Date().getFullYear() - 15, 0, 1)
      .toISOString()
      .slice(0, 10),
  }));
if (!child?.linked) {
  const token = await call(adult, "invite", {
    id,
    email: "op-teen@example.invalid",
  });
  await call(teen, "claim", { token });
}
assert.equal((await call(teen, "info")).role, "teen");
const row = await call(teen, "read", { id });
if (!row.body) {
  const body = fresh("UTC");
  body.name = "Synthetic";
  await call(teen, "write", { id, revision: row.revision, body });
}
await assert.rejects(() => call(adult, "read", { id }), /Access denied/);
const summary = await call(adult, "summary", { id });
assert.deepEqual(Object.keys(summary).sort(), ["activeDays", "workouts"]);
console.log(
  "Two verified test logins, invitation, supervised journal isolation and summary passed.",
);
const browser = await chromium.launch();
let jpg;
try {
  const page = await browser.newPage();
  await page.setContent(
    '<div style="font:32px sans-serif">Test meal • 3 boiled eggs, 2 slices of toast</div>',
  );
  jpg = await page.screenshot({
    type: "jpeg",
    clip: { x: 0, y: 0, width: 710, height: 100 },
  });
} finally {
  await browser.close();
}
const path = id + "/" + crypto.randomUUID() + ".jpg";
const files = teen.storage.from("meals");
await checked(
  files.upload(path, jpg, { contentType: "image/jpeg", cacheControl: "0" }),
);
try {
  const blob = await checked(files.download(path));
  assert.equal(blob.size, jpg.length);
  const other = await adult.storage.from("meals").download(path);
  assert(other.error);
} finally {
  const deleted = await checked(files.remove([path]));
  assert.equal(deleted.length, 1);
}
assert.equal(
  (await checked(files.list(id))).filter((x) => x.name === path.split("/")[1])
    .length,
  0,
);
assert(
  (
    await files.download(
      path,
      { cacheNonce: crypto.randomUUID() },
      { cache: "no-store" },
    )
  ).error,
);
console.log(
  "Private JPEG upload, owner read, guardian denial, deletion and absence passed.",
);
async function request(session, kind, consent, image) {
  return fetch("http://127.0.0.1:8796/api/ai", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      kind,
      text: "Three boiled eggs and two slices of toast",
      profile: id,
      consent,
      image,
    }),
    signal: AbortSignal.timeout(45000),
  });
}
await call(adult, "scan", { id, enabled: false });
assert.equal((await request(b.session, "meal", true)).status, 429);
await call(adult, "scan", { id, enabled: true });
try {
  assert.equal((await request(b.session, "meal", false)).status, 429);
  assert.equal((await request(b.session, "week", true)).status, 429);
  const r = await request(
    b.session,
    "meal",
    true,
    "data:image/jpeg;base64," + jpg.toString("base64"),
  );
  const json = await r.json();
  if (!r.ok) throw Error("Cloudflare scan " + r.status + " " + json.error);
  const foods = scanFoods(json, [{ name: "Eggs", qty: 3 }]);
  assert.ok(
    foods.some((x) => x.match),
    "Check the model's food names: " + foods.map((x) => x.name),
  );
  assert.ok(foods.some((x) => x.include && /toast|bread/i.test(x.name)));
  console.log(
    "Consent checks and live meal review passed",
    foods.map((x) => x.name),
  );
} finally {
  await call(adult, "scan", { id, enabled: false });
  await adult.auth.signOut();
  await teen.auth.signOut();
}
