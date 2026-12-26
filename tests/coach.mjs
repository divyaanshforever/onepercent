import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import {
  bmi,
  kg,
  months,
  height,
  maintenance,
  estimate,
  weekly,
} from "../lib/coach.ts";
import { fresh, shift } from "../lib/model.ts";
test("BMI date boundaries and CDC reference points", () => {
  assert.equal(bmi(56, 170, 240, "M").value.toFixed(1), "19.4");
  assert.equal(
    bmi(kg(65 / 0.45359237, "lb"), 160, 360, "F").value.toFixed(1),
    "25.4",
  );
  assert.equal(bmi(12, 90, 23, "F"), undefined);
  assert.equal(bmi(16.54777487, 100, 24, "M").percentile.toFixed(1), "50.0");
  assert.equal(bmi(21.0676, 100, 24, "M").percentile.toFixed(1), "99.0");
  assert.ok(bmi(64, 165, 239, "F").percentile);
  assert.equal(bmi(64, 165, 240, "F").percentile, null);
  assert.equal(months("2008-03-02", "2026-03-01"), 215);
  assert.equal(
    height({ heights: { "2020-01-01": 160, "2024-02-01": 166 } }, "2023-01-01"),
    160,
  );
});
test("energy equations across age, activity, and sex; exclusions and macro budgets", () => {
  for (const [age, sex, expected] of [
    [18, "M", [2587, 2706, 2996, 3331]],
    [18, "F", [2064, 2318, 2453, 2805]],
    [22, "M", [2409, 2591, 2766, 2968]],
    [22, "F", [2059, 2223, 2359, 2603]],
  ]) {
    const results = expected.map((_, activity) =>
      maintenance(age, { activity, sex, eligible: true }, 56, 170),
    );
    assert.deepEqual(results, expected);
  }
  const p = { activity: 1, sex: "M", eligible: true, pace: "gradual" };
  for (const kind of [
    "Lean down",
    "Maintain weight",
    "Gain weight",
    "Build muscle",
  ]) {
    const {
      base,
      targets: [k, pr, c, f],
    } = estimate(27, p, 65, 160, kind);
    assert.ok(Math.abs(k - pr * 4 - c * 4 - f * 9) <= 2);
    assert.equal(
      Math.sign(k - base),
      kind === "Lean down" ? -1 : kind === "Maintain weight" ? 0 : 1,
    );
  }
  assert.equal(estimate(17, p, 65, 160, "Build muscle"), undefined);
  assert.equal(
    estimate(22, { ...p, eligible: false }, 65, 160, "Build muscle"),
    undefined,
  );
  assert.equal(estimate(22, p, 56, 170, "Lean down"), undefined);
});
test("weekly comparisons require complete confirmed evidence and use actual windows", () => {
  const d = fresh("UTC"),
    t = "2027-03-01";
  d.plans[0].since = d.goals[0].since = "2026-12-01";
  d.finished = {};
  for (let i = 1; i <= 7; i++) {
    const day = shift(t, -i);
    d.meals[day] = [{ qty: 1, mac: [2150, 100, 240, 80, 32] }];
    d.finished[day] = { revision: 0 };
  }
  for (const cadence of ["Daily", "Weekly", "Monthly"]) {
    d.plans[0].cadence = cadence;
    d.weights = {};
    const days = cadence === "Daily" ? 7 : 1;
    for (let i = 1; i <= days; i++) {
      d.weights[shift(t, -i)] = 64;
      d.weights[shift(t, -i - (cadence === "Monthly" ? 28 : 7))] = 65;
    }
    assert.equal(weekly(d, t).delta, -1);
    assert.ok(weekly(d, t).ready);
    d.meals["2027-02-27"][0].mac[1] = null;
    assert.ok(!weekly(d, t).ready);
    d.meals["2027-02-27"][0].mac[1] = 1;
    d.weights = {};
    assert.ok(!weekly(d, t).ready);
  }
});
test("migration rollback, isolation, consent, summaries, invitations and birthdays", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(await readFile("tests/fixture.sql", "utf8"));
    const load = async (name) =>
      pg.exec(await readFile("supabase/" + name + ".sql", "utf8"));
    await load("setup");
    await load("guard");
    const a = "11111111-1111-4111-8111-111111111111",
      b = "22222222-2222-4222-8222-222222222222",
      c = "33333333-3333-4333-8333-333333333333";
    const user = async (id) =>
      pg.exec(`reset role;set role authenticated;set app.uid='${id}'`);
    const one = async (sql, args = []) =>
      Object.values((await pg.query(sql, args)).rows[0])[0];
    const call = (action, args = {}) =>
      one("select op_profile($1,$2)", [action, JSON.stringify(args)]);
    await pg.exec(
      `insert into invites values('a@test.net'),('b@test.net'),('c@test.net');insert into auth.users values('${a}','a@test.net',now()),('${b}','b@test.net',now()),('${c}','c@test.net',now());insert into journals values('${a}',4,'{"name":"A"}') `,
    );
    await pg.exec("begin");
    await load("profiles");
    await pg.exec("rollback");
    await load("profiles");
    await load("profiles");
    assert.equal(await one("select count(*) from op_private.profiles"), 3);
    await user(a);
    assert.equal(await one("select revision from journals"), 4);
    await assert.rejects(() => call("info", { id: b }));
    assert.equal(await call("ai", { kind: "week" }), false);
    await call("register", { dob: "1990-01-01", zone: "UTC" });
    await assert.rejects(() =>
      call("register", { dob: "1991-01-01", zone: "UTC" }),
    );
    await pg.exec(
      "reset role;update op_private.profiles set family=true where id='" +
        a +
        "'",
    );
    await user(a);
    const dob = await one(
      "select (current_date-interval '12 years')::date::text",
    );
    const id = await call("create", { name: "Test", dob });
    const body = {
      name: "private",
      weights: { "2026-02-02": 61 },
      unit: "kg",
      sessions: {},
      checks: {},
      meals: {},
    };
    await call("write", { id, revision: 0, body });
    await assert.rejects(() => call("write", { id, revision: 0, body }));
    const birthday = async (n) =>
      pg.exec(
        "reset role;update op_private.profiles set dob=current_date-interval '" +
          n +
          " years' where id='" +
          id +
          "'",
      );
    await pg.query("insert into storage.objects values($1,'meals')", [
      id + "/test.jpg",
    ]);
    assert.equal(await one("select count(*) from storage.objects"), 1);
    await birthday(13);
    await user(a);
    await assert.rejects(() => call("read", { id }));
    assert.equal(await one("select op_access($1)", [id]), false);
    assert.equal(await one("select count(*) from storage.objects"), 0);
    const token = await call("invite", { id, email: "b@test.net" });
    await user(c);
    await assert.rejects(() => call("claim", { token }));
    await assert.rejects(() => call("summary", { id }));
    await user(b);
    await assert.rejects(() =>
      call("register", { dob: "1990-01-01", zone: "UTC" }),
    );
    await call("claim", { token });
    assert.equal(await one("select count(*) from storage.objects"), 1);
    await assert.rejects(() =>
      call("write", {
        id,
        revision: 1,
        body: { ...body, coachHistory: { x: {} } },
      }),
    );
    await assert.rejects(() => call("claim", { token }));
    assert.deepEqual((await call("read", { id })).body, body);
    assert.equal(await call("ai", { id, kind: "meal", consent: true }), false);
    await user(a);
    await call("scan", { id, enabled: true });
    assert.deepEqual(await call("summary", { id }), {
      activeDays: 0,
      workouts: 0,
    });
    await user(b);
    assert.equal(await call("ai", { id, kind: "meal", consent: false }), false);
    assert.equal(await call("ai", { id, kind: "meal", consent: true }), true);
    assert.equal(await call("ai", { id, kind: "week", consent: true }), false);
    await call("share", { id, fields: ["weight"] });
    await user(a);
    assert.equal((await call("summary", { id })).weight, "61 kg");
    await call("scan", { id, enabled: false });
    await user(b);
    assert.equal(await call("ai", { id, kind: "meal", consent: true }), false);
    await call("share", { id, fields: [] });
    await user(a);
    assert.equal((await call("summary", { id })).weight, undefined);
    await birthday(18);
    await user(a);
    await assert.rejects(() => call("summary", { id }));
    await user(b);
    assert.equal((await call("info")).role, "self");
    await call("share", { id, fields: ["summary"] });
    await user(a);
    assert.equal((await call("summary", { id })).workouts, 0);
    await user(b);
    assert.deepEqual((await call("read", { id })).body, body);
  } finally {
    await pg.close();
  }
});
