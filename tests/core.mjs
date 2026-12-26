import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  sample,
  nextLift,
  exercises,
  library,
  today,
  due,
  score,
  shift,
  saveFood,
  total,
  date,
} from "../lib/model.ts";
import api from "../worker/index.ts";
test("checklist quantities update one serving and allow another", () => {
  const m = { name: "Eggs", id: "egg", qty: 5, mac: [70, 6, null, 4, null] };
  const a = saveFood([m], { ...m, qty: 3 });
  assert.equal(a.length, 1);
  assert.equal(total(a)[0], 210);
  assert.equal(total(saveFood(a, { ...m, id: "second" }))[0], 560);
});
test("monthly schedule clips to month end and keeps rest days out of the score", () => {
  const d = sample("UTC"),
    p = d.plans[0];
  p.since = "2026-01-31";
  p.cadence = "Monthly";
  p.habits = [];
  p.split = p.split.map(() => ({ name: "", moves: [] }));
  d.weights = { "2026-02-28": 70 };
  assert.equal(due(d, "2026-02-27").length, 0);
  assert.equal(score(d, "2026-02-01", "2026-02-28").percent, 100);
  assert.equal(score(d, "2026-03-01", "2026-03-30").percent, null);
});
test("balances categories independently of task counts", () => {
  const d = sample("UTC"),
    p = d.plans[0],
    s = "2026-01-05";
  p.since = s;
  p.cadence = "Weekly";
  p.habits = [p.habits[1]];
  p.split = p.split.map(() => ({ name: "", moves: [] }));
  d.checks = {};
  d.weights = { [s]: 72 };
  assert.equal(score(d, s, shift(s, 6)).percent, 50);
});
test("membership, account isolation, file paths and daily AI allowance in PostgreSQL", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("tests/fixture.sql", "utf8"));
    await pg.exec(await readFile("supabase/setup.sql", "utf8"));
    await pg.exec(await readFile("supabase/guard.sql", "utf8"));
    await pg.query("insert into invites values ($1)", ["a@example.org\n"]);
    await pg.exec(await readFile("supabase/normalize_invites.sql", "utf8"));
    await pg.query("insert into invites values ($1)", [
      "\t B@Example.Org \r\n",
    ]);
    await pg.query("update invites set email=$1 where email='b@example.org'", [
      " B@example.org\u00a0",
    ]);
    await assert.rejects(
      () =>
        pg.query("insert into invites values ($1)", [
          "a@example.org\nsecond@example.org",
        ]),
      /one email/,
    );
    await assert.rejects(
      () =>
        pg.exec(
          "insert into auth.users values ('33333333-3333-4333-8333-333333333333','other@example.org',now())",
        ),
      /Invitation required/,
    );
    const a = "11111111-1111-4111-8111-111111111111",
      b = "22222222-2222-4222-8222-222222222222";
    await pg.exec(`
 insert into auth.users values('${a}','a@example.org',now()),('${b}','b@example.org',now());
 set role supabase_auth_admin;`);
    const scalar = async (sql) =>
      Object.values((await pg.query(sql)).rows[0])[0];
    assert.equal(
      await scalar(
        `select (invite_only('{"user":{"email":"other@example.org"}}')->'error'->>'http_code')::int`,
      ),
      403,
    );
    await pg.exec(
      `reset role; set role authenticated; set app.uid='${a}'; insert into journals(body) values('{}');insert into storage.objects values('${a}/a.jpg','meals');`,
    );
    for (let i = 0; i < 21; i++)
      assert.equal(await scalar("select use_ai()"), i < 20);
    await pg.exec(`set app.uid='${b}'`);
    assert.equal(await scalar("select count(*) from journals"), 0);
    assert.equal(await scalar("select count(*) from storage.objects"), 0);
    await assert.rejects(() =>
      pg.exec(`insert into storage.objects values('${a}/private.jpg','meals')`),
    );
    await pg.exec(
      `reset role;delete from invites where email='b@example.org';set role authenticated`,
    );
    assert.equal(await scalar("select allow_member()"), false);
  } finally {
    await pg.close();
  }
});
test("Worker denies anonymous access and routes a simulated meal without calling Groq", async () => {
  const url = "https://example.org/api/ai",
    env = {
      SUPABASE_URL: "https://example.org",
      SUPABASE_PUBLISHABLE_KEY: "test",
      AI: { run: async () => ({ response: '{"name":"toast"}' }) },
    };
  assert.equal(
    (await api.fetch(new Request(url, { method: "POST" }), env)).status,
    401,
  );
  const old = global.fetch;
  try {
    global.fetch = async (u) => {
      assert.match(u, /rpc\/op_profile$/);
      return Response.json(true);
    };
    const result = await api.fetch(
      new Request(url, {
        method: "POST",
        headers: { authorization: "Bearer token", "content-length": "40" },
        body: JSON.stringify({ kind: "meal", text: "toast" }),
      }),
      env,
    );
    assert.deepEqual(await result.json(), { name: "toast" });
  } finally {
    global.fetch = old;
  }
});

import { scanFoods, unusedPhotos } from "../lib/model.ts";
test("mixed scans keep edited eggs, permit overrides and keep unknowns", () => {
  const logged = [{ id: "habit", qty: 3, name: "Eggs", mac: [70, 6, 0, 5, 0] }];
  const rows = scanFoods(
    {
      foods: [
        { name: "3 boiled eggs", qty: 3, mac: [70, 6, 0, 5, 0] },
        { name: "Toast", qty: 2, mac: [80, null, 15, -1] },
      ],
    },
    logged,
  );
  assert.deepEqual(
    rows.map((r) => r.include),
    [false, true],
  );
  assert.deepEqual(rows[1].mac, [80, null, 15, null, null]);
  assert.equal(total([...logged, ...rows.filter((r) => r.include)])[0], 370);
  assert.equal(total([...logged, ...rows])[0], 580);
  assert.equal(
    scanFoods({ foods: [{ name: "Egg salad", mac: [] }] }, logged)[0].include,
    true,
  );
  assert.throws(() => scanFoods({ foods: [] }, logged));
  assert.throws(() => scanFoods({ foods: [null] }, logged));
});
test("photo cleanup waits for the last reference across entries and days", () => {
  const m = { id: "one", photo: "a.jpg" },
    n = { id: "two", photo: "a.jpg" };
  assert.deepEqual(unusedPhotos([m, n], { tomorrow: [n] }), []);
  assert.deepEqual(unusedPhotos([m, n], { today: [] }), ["a.jpg"]);
});

test("Every selectable exercise has a muscle-specific tier and secondary muscles", async () => {
  const { lifts } = await import("../lib/lifts.ts");
  assert.equal(exercises.length, new Set(exercises).size);
  assert.ok(exercises.length >= 80);
  for (const name of exercises) {
    const { primary, secondary, group, tier } = lifts[name];
    assert.ok(primary && secondary && library[group].includes(name));
    assert.match(tier, /^[SAB]$/);
  }
});
test("Two consecutive completed sessions meeting the same target prompt an increase", () => {
  const move = "Barbell bench press",
    goal = { weight: 40, reps: 8, sets: 3, step: 2.5 };
  const workout = (reps) => ({
    done: true,
    moves: [move],
    targets: { [move]: goal },
    sets: { [move]: reps.map((r) => [40, r]) },
  });
  const sessions = {
    "2026-01-01": workout([8, 8, 8]),
    "2026-01-02": { done: true, moves: ["Leg press"], sets: {} },
    "2026-01-04": workout([8, 8, 8]),
  };
  const next = () => nextLift(sessions, "2026-01-05", move);
  assert.ok(next().increase);
  assert.equal(next().base.step, 2.5);
  sessions["2026-01-04"] = workout([8, 8, 7]);
  assert.equal(next().increase, false);
  sessions["2026-01-04"] = workout([8, 8, 8]);
  sessions["2026-01-04"].done = false;
  assert.equal(next().increase, false);
  delete sessions["2026-01-01"].targets;
  assert.equal(next().base.weight, 40);
});
test("Rest applies to one date and muscle scores count logged sets only", async () => {
  const { engagement } = await import("../lib/engagement.ts");
  const d = sample("UTC"),
    day = today("UTC");
  const split = d.plans.at(-1).split[date(day).getDay()];
  split.moves = ["Barbell bench press", "Hack squat"];
  d.restDays = { [day]: true };
  assert.equal(
    due(d, day).some((t) => t.id === "workout"),
    false,
  );
  assert.equal(
    due(d, shift(day, 7)).some((t) => t.id === "workout"),
    true,
  );
  const sets = {
    "Barbell bench press": [
      [40, 8],
      [40, 8],
    ],
  };
  assert.deepEqual(engagement({ ...split, sets }), {
    Chest: 2,
    "Front delts": 1,
    Triceps: 1,
  });
  for (const move of exercises)
    assert.ok(
      !(
        "undefined" in engagement({ moves: [move], sets: { [move]: [[0, 8]] } })
      ),
    );
});
