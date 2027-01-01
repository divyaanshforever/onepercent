import { test } from "node:test";
import assert from "node:assert/strict";
import api, { Allowance } from "../worker/index.ts";
import { update } from "../worker/allowance.ts";

function account(zone = "Asia/Kolkata") {
  let ledger,
    now = Date.parse("2026-12-28T18:29:00Z");
  const run = (op) => {
    const r = update(ledger, op, zone, now);
    ledger = r.ledger;
    return r;
  };
  const reserve = (reserve = "chat", automatic = true) =>
    run({ reserve, automatic });
  const finish = (finish, ok = true) => run({ finish, ok, text: "summary" });
  return {
    reserve,
    finish,
    at: (t) => (now = Date.parse(t)),
    state: () => ledger,
  };
}

test("shared limit reserves both insights and frees weekly slot after Monday", () => {
  const a = account();
  for (let i = 0; i < 18; i++)
    a.finish(a.reserve(i % 2 ? "meal" : "split").body.id);
  assert.equal(a.reserve().status, 429);
  const first = a.reserve("week");
  assert.equal(a.reserve("week").status, 409);
  a.finish(first.body.id);
  a.finish(a.reserve("daily").body.id);
  assert.equal(a.state().used, 20);
  assert.equal(a.reserve("daily").body.text, "summary");
  a.at("2026-12-28T18:30:00Z");
  assert.equal(a.reserve("week").body.text, "summary");
  assert.equal(a.state().used, 0);
  for (let i = 0; i < 19; i++) a.finish(a.reserve().body.id);
  assert.equal(a.reserve().status, 429);
  assert.ok(a.reserve("daily").body.id);
  a.at("2027-01-03T18:30:00Z");
  assert.ok(a.reserve("week").body.id);
});

test("refund once, recover abandoned calls, cap attempts, retain no chat", () => {
  const a = account();
  const id = a.reserve().body.id;
  a.finish(id, false);
  assert.equal(a.finish(id, false).status, 409);
  assert.equal(a.state().failures, 1);
  // Move to a fresh day, then abandon a reservation within that day.
  a.at("2026-12-29T04:00:00Z");
  const expired = a.reserve().body.id;
  a.at("2026-12-29T04:01:01Z");
  assert.equal(a.finish(expired).status, 409);
  for (let i = 0; i < 24; i++)
    a.finish(a.reserve("meal", false).body.id, false);
  assert.equal(a.reserve("meal", false).status, 429);
  assert.equal(a.state().used, 0);
  a.at("2026-12-30T04:01:01Z");
  a.finish(a.reserve().body.id);
  assert.doesNotMatch(JSON.stringify(a.state()), /summary/);
});
test("daily expiry follows a 23-hour local day", () => {
  const a = account("America/New_York");
  a.at("2026-03-08T05:00:00Z");
  a.finish(a.reserve("daily").body.id);
  assert.equal(a.state().cache.daily.until, Date.parse("2026-03-09T04:00:00Z"));
});

test("Worker verifies profile and consent, routes requests and filters provider data", async (t) => {
  let ledger,
    calls = 0,
    reply = "Keep a steady routine.";
  const info = {
    id: "verified",
    stage: 2,
    role: "self",
    zone: "UTC",
    dob: "1996-04-10",
  };
  const object = new Allowance({
    blockConcurrencyWhile: (fn) => fn(),
    storage: {
      get: async () => structuredClone(ledger),
      put: async (_, v) => (ledger = structuredClone(v)),
      setAlarm: async () => {},
    },
  });
  const env = {
    SUPABASE_URL: "https://example.org",
    SUPABASE_PUBLISHABLE_KEY: "test",
    GROQ_API_KEY: "test",
    QUOTA: {
      idFromName: (id) => {
        assert.equal(id, info.id);
        return id;
      },
      get: () => ({
        fetch: (url, init) => object.fetch(new Request(url, init)),
      }),
    },
    AI: {
      run: async () => ({
        response: {
          foods: [{ name: "toast", mac: [80, 2, 15, 1, 2], qty: 1 }],
          vendor: "Cloudflare",
        },
      }),
    },
  };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    if (url.endsWith("/rpc/op_profile")) {
      assert.equal(JSON.parse(init.body).action, "info");
      return Response.json(info);
    }
    assert.equal(new URL(url).hostname, "api.groq.com");
    assert.doesNotMatch(init.body, /1996-04-10|verified/);
    calls++;
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ text: reply }) } }],
    });
  });
  const run = (kind, consent = true, authorization = "Bearer token") =>
    api.fetch(
      new Request("https://example.org/api/ai", {
        method: "POST",
        headers: { authorization, "content-length": "64" },
        body: JSON.stringify({
          kind,
          consent,
          text: "sample",
          profile: "untrusted",
        }),
      }),
      env,
    );
  assert.equal((await run("meal", true, "")).status, 401);
  assert.equal((await run("chat", false)).status, 403);
  assert.equal((await run("daily", false)).status, 403);
  assert.deepEqual(await (await run("meal")).json(), {
    foods: [{ name: "toast", mac: [80, 2, 15, 1, 2], qty: 1 }],
  });
  for (const kind of ["goal", "chat", "daily", "daily", "week", "week"])
    assert.deepEqual(await (await run(kind)).json(), { text: reply });
  assert.deepEqual(await (await run("usage")).json(), {
    remaining: 15,
    reserved: 0,
  });
  assert.equal(calls, 4);
  assert.equal(ledger.used, 5);
  for (reply of ["Groq", "Cloudflare", ""]) {
    const r = await run("chat");
    assert.equal(r.status, 503);
    assert.doesNotMatch(await r.text(), /groq|cloudflare/i);
  }
  assert.equal(ledger.used, 5);
  assert.equal(ledger.failures, 3);
  info.stage = 1;
  assert.equal((await run("usage")).status, 403);
  assert.equal((await run("week")).status, 403);
  info.role = "teen";
  assert.equal((await run("meal")).status, 403);
  info.scan = true;
  assert.equal((await run("meal", false)).status, 403);
  assert.equal((await run("split")).status, 403);
  assert.equal((await run("meal")).status, 200);
  info.role = "child";
  assert.equal((await run("meal")).status, 403);
});

import { summary, chatText } from "../lib/chat.ts";
import { sample, today } from "../lib/model.ts";
test("chat shares only relevant aggregates and bounded recent turns", () => {
  const d = sample("UTC"),
    day = today("UTC");
  d.name = "private name";
  d.meals[day] = [
    {
      id: "id",
      name: "private food",
      qty: 1,
      photo: "private photo",
      mac: [300, null],
    },
  ];
  const food = summary(d, day, "Ideas for breakfast?");
  assert.deepEqual(Object.keys(food), ["Goal", "Nutrition"]);
  assert.match(food.Nutrition, /protein unknown/);
  assert.doesNotMatch(JSON.stringify(food), /private/);
  assert.deepEqual(Object.keys(summary(d, day, "How is my workout routine?")), [
    "Goal",
    "Training",
  ]);
  const turns = Array.from({ length: 6 }, (_, i) => ({
    question: "Q" + i,
    answer: "reply",
  }));
  const payload = JSON.parse(chatText("next", turns));
  assert.equal(payload.journal, undefined);
  assert.deepEqual(payload.recent, turns.slice(-4));
  assert.ok(
    chatText(
      "next",
      turns.map((t) => ({ ...t, answer: "\n".repeat(2000) })),
      food,
    ).length <= 16000,
  );
});
test("reading the remaining balance does not reserve credits", () => {
  const a = account();
  for (let i = 0; i < 30; i++)
    assert.deepEqual(a.reserve("usage").body, { remaining: 18, reserved: 2 });
  const hold = a.reserve();
  assert.equal(a.reserve("usage").body.remaining, 17);
  a.finish(hold.body.id, false);
  assert.equal(a.reserve("usage").body.remaining, 18);
});
