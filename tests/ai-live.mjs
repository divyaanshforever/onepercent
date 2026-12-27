// Dedicated synthetic accounts only. Never run against a personal journal.
import { createClient } from "@supabase/supabase-js";

import assert from "node:assert/strict";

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
const adult = client();
const { data, error } = await adult.auth.signInWithPassword({
  email: "op-adult@example.invalid",
  password: process.env.OP_ADULT,
});
assert.ifError(error);
async function run(kind, text) {
  const res = await fetch("http://127.0.0.1:8796/api/ai", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + data.session.access_token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ kind, text, consent: true }),
    signal: AbortSignal.timeout(50000),
  });
  assert.equal(res.status, 200, kind + " HTTP " + res.status);
  const v = await res.json();
  assert.doesNotMatch(JSON.stringify(v), /groq|cloudflare/i);
  console.log(kind, "OK");
  return v;
}
if (!process.argv.includes("--coach-only")) {
  assert.ok((await run("meal", "Two boiled eggs")).foods.length);
  assert.ok(
    (await run("split", "Monday: Bench press, squats")).days.some(
      (d) => d.day === 1 && d.moves.length,
    ),
  );
}
if (!process.argv.includes("--imports-only")) {
  assert.ok(
    (await run("goal", "Goal: build strength. Two training days.")).text,
  );
  const first = await run("daily", "Rest day. No meals yet.");
  assert.deepEqual(await run("daily", "Rest day. No meals yet."), first);
}
