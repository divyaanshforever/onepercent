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
    const today = await one("select (now() at time zone 'UTC')::date::text");
    const entry = { version: "DRI-2023.v1", targets: [2686, 90, 379, 90, 38] };
    const history = { [today + "T12:00:00Z"]: entry };
    const saveTargets = (coachHistory) =>
      pg.query(
        "update journals set body=$1,revision=revision+1 returning revision",
        [
          JSON.stringify({
            nutrition: { eligible: true },
            goals: [{ since: today, targets: entry.targets }],
            coachHistory,
          }),
        ],
      );
    await assert.rejects(() => saveTargets(history), /Tracking only/);
    await pg.exec(
      `reset role;update op_private.profiles set stage=1 where id='${a}'`,
    );
    await user(a);
    assert.equal((await call("info")).stage, 0);
    const beta = { nutritionBeta: 1 };
    assert.equal((await call("info", beta)).stage, 1);
    assert.equal(await call("ai", { ...beta, kind: "week" }), false);
    for (const age of [19, 101, 20]) {
      await pg.exec(
        `reset role;update op_private.profiles set dob=current_date-interval '${age} years' where id='${a}'`,
      );
      await user(a);
      assert.equal((await call("info", beta)).stage, age === 20 ? 1 : 0);
      if (age !== 20)
        await assert.rejects(() => saveTargets(history), /Tracking only/);
    }
    assert.equal((await saveTargets(history)).rows[0].revision, 5);
    await assert.rejects(
      () => saveTargets({ ...history, [today]: entry }),
      /Review unavailable/,
    );
    await assert.rejects(() => saveTargets(undefined), /Keep accepted history/);
    await pg.exec(
      `reset role;update op_private.profiles set stage=2 where id='${a}'`,
    );
    await user(a);
    const sunday = await one(
      "select (current_date-extract(isodow from current_date)::int)::text",
    );
    const days = Array.from({ length: 7 }, (_, i) => shift(sunday, -i));
    const evidence = {
      meals: Object.fromEntries(
        days.map((day) => [day, [{ qty: 1, mac: [2200, 100, 280, 70, 30] }]]),
      ),
      finished: Object.fromEntries(days.map((day) => [day, { revision: 0 }])),
      mealRevision: { [sunday]: 1 },
    };
    await pg.query(
      "update journals set revision=revision+1,body=body || $1::jsonb",
      [JSON.stringify(evidence)],
    );
    await assert.rejects(
      () => saveTargets({ ...history, [sunday]: entry }),
      /Review unavailable/,
    );
    await pg.exec(
      `reset role;update op_private.profiles set stage=0 where id='${a}'`,
    );
    await user(a);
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

// Health Canada EER tables, in hundredths. Keep growth separate and use
// integer arithmetic so the reference does not share production rounding.
test("Stage 1 maintenance matches independent DRI reference arithmetic", () => {
  const rows = [
    [-44751, 368, 1301, 1315, 2000],
    [1912, 368, 862, 2028, 2000],
    [-38819, 368, 1266, 2046, 2000],
    [-67175, 368, 1538, 2325, 2000],
    [5559, -2225, 843, 1707, 2000],
    [-29754, -2225, 1277, 1473, 2000],
    [-18955, -2225, 1174, 1834, 2000],
    [-70959, -2225, 1822, 1425, 2000],
    [75307, -1083, 650, 1410],
    [58147, -1083, 830, 1494],
    [100482, -1083, 652, 1591],
    [-51788, -1083, 1561, 1911],
    [58490, -701, 572, 1171],
    [57577, -701, 660, 1214],
    [71025, -701, 654, 1234],
    [51183, -701, 907, 1256],
  ];
  for (const [i, [offset, years, cm, kg100, growth = 0]] of rows.entries()) {
    const sex = i % 8 < 4 ? "M" : "F",
      activity = i % 4;
    for (const age of i < 8 ? [18] : [19, 20, 25, 50, 51, 70, 100])
      for (const h of [150, 160, 170, 181, 190])
        for (const w of [50, 56, 65, 73, 82, 100]) {
          const expected = Math.floor(
            (offset + years * age + cm * h + kg100 * w + growth + 50) / 100,
          );
          assert.equal(
            maintenance(age, { sex, activity, eligible: true }, w, h),
            expected,
            JSON.stringify({ age, sex, activity, w, h, expected }),
          );
        }
  }
});
test("Stage 1 rejects incomplete profiles and unsupported goals", () => {
  const p = { eligible: true, sex: "M", activity: 1, pace: "gradual" };
  for (const patch of [
    { sex: undefined },
    { sex: "X" },
    { eligible: "false" },
    { activity: "1" },
    { activity: 4 },
    { pace: "invalid" },
  ]) {
    assert.equal(
      estimate(25, { ...p, ...patch }, 65, 160, "Build muscle"),
      undefined,
    );
  }
  assert.equal(estimate(25, p, 65, 160, "unknown"), undefined);
  for (const [w, h] of [
    [null, 160],
    [65, undefined],
    ["65", 160],
    [65, "160"],
    [42, 170],
    [103, 160],
    [32, 119],
    [120, 231],
  ])
    assert.equal(estimate(25, p, w, h, "Gain weight"), undefined);
});
test("Stage 1 examples and unit conversion preserve target order", () => {
  const p = { eligible: true, activity: 1, pace: "gradual" };
  for (const [sex, w, h, goal, base, targets] of [
    ["M", 56, 170, "Build muscle", 2558, [2686, 90, 379, 90, 38]],
    ["F", 65, 160, "Lean down", 2246, [2134, 78, 296, 71, 25]],
  ]) {
    for (const weight of [w, kg(w / 0.45359237, "lb")]) {
      const result = estimate(25, { ...p, sex }, weight, h, goal);
      assert.equal(result.base, base);
      assert.deepEqual(result.targets, targets);
    }
  }
});
test("Stage 1 macro budgets, age bands, calorie bounds and goal adjustments", () => {
  let accepted = 0;
  for (const age of [17, 18, 19, 20, 25, 50, 51, 70, 100, 101])
    for (const sex of ["M", "F"])
      for (const activity of [0, 1, 2, 3])
        for (const pace of ["gradual", "moderate"])
          for (const h of [120, 150, 160, 170, 190, 230])
            for (const w of [40, 56, 65, 72, 88, 110, 135, 170])
              for (const [kind, dir] of [
                ["Lean down", -1],
                ["Build muscle", 1],
                ["Gain weight", 1],
                ["Maintain weight", 0],
              ]) {
                const p = { age, sex, activity, pace, eligible: true };
                const result = estimate(age, p, w, h, kind);
                const base = maintenance(age, p, w, h);
                const bmiIndex = (w * 10000) / (h * h);
                const kcal = Math.round(
                  base +
                    (age < 20
                      ? 0
                      : dir *
                        Math.min(300, base / (pace === "moderate" ? 10 : 20))),
                );
                const valid =
                  age >= 20 &&
                  age <= 100 &&
                  bmiIndex >= (dir === -1 ? 25 : 18.5) &&
                  bmiIndex < 40 &&
                  base >= 1500 &&
                  base <= 4500 &&
                  kcal >= 1500 &&
                  kcal <= 4500 &&
                  Math.floor((kcal * 6) / 100) >= w * (age === 18 ? 0.85 : 0.8);
                assert.equal(
                  !!result,
                  valid,
                  JSON.stringify({
                    age,
                    sex,
                    activity,
                    pace,
                    h,
                    w,
                    kind,
                    base,
                    kcal,
                  }),
                );
                if (!result) continue;
                accepted++;
                const [k, pr, c, f, fiber] = result.targets;
                assert.equal(k, kcal);
                assert.ok(pr * 100 >= k * 3 && pr * 100 <= k * 6);
                assert.ok(pr >= w * (age === 18 ? 0.85 : 0.8));
                assert.ok(c * 400 >= k * 45 && c * 400 <= k * 65);
                assert.equal(f, Math.round(k / 30));
                assert.ok(Math.abs(k - pr * 4 - c * 4 - f * 9) <= 2);
                assert.equal(
                  fiber,
                  sex === "M"
                    ? age <= 50
                      ? 38
                      : 30
                    : age === 18
                      ? 26
                      : age <= 50
                        ? 25
                        : 21,
                );
              }
  assert.equal(accepted, 7163);
});

test("Daily averages use elapsed time and a new week requires fresh evidence", () => {
  const d = fresh("UTC"),
    t = "2027-03-01";
  d.plans[0].since = d.goals[0].since = "2026-12-01";
  d.plans[0].cadence = "Daily";
  d.goals[0].targets[0] = 2000;
  d.weights = {};
  d.finished = {};
  for (let i = 1; i <= 7; i++) {
    const day = shift(t, -i);
    d.meals[day] = [{ qty: 1, mac: [2000, 100, 240, 70, 32] }];
    d.finished[day] = { revision: 0 };
  }
  // Thu–Sun followed by Mon–Thu. The two means are four days apart.
  for (let i = 0; i < 4; i++) {
    d.weights[shift(t, -8 - i)] = 70;
    d.weights[shift(t, -4 - i)] = 70.2;
  }
  const r = weekly(d, t);
  assert.ok(r.ready);
  assert.ok(Math.abs(r.trend - 0.005) < 1e-10);
  assert.equal(weekly(d, shift(t, 7)).ready, false);
  d.coachHistory = { [r.end]: {} };
  assert.equal(weekly(d, t).ready, false);
  d.coachHistory = {};
  d.mealRevision = { [r.end]: 1 };
  assert.equal(weekly(d, t).ready, false);
});

test("weekly changes respect trend thresholds, direction and calorie cap", () => {
  const p = { eligible: true, activity: 1, sex: "M", pace: "gradual" };
  for (const [kind, dir] of [
    ["Build muscle", 1],
    ["Lean down", -1],
  ]) {
    const base = maintenance(25, p, 65, 160);
    for (const [trend, correction] of [
      [0, 50],
      [0.001, 0],
      [0.005, 0],
      [0.005001, -50],
      [0.01, -50],
      [-0.008, 0],
    ]) {
      const r = estimate(25, p, 65, 160, kind, trend * dir);
      assert.equal(
        r.targets[0],
        Math.round(base + dir * (base * 0.05 + correction)),
      );
      assert.ok(
        Math.abs(
          r.targets[0] - r.targets[1] * 4 - r.targets[2] * 4 - r.targets[3] * 9,
        ) <= 2,
      );
    }
    for (const trend of [0.010001, -0.010001, NaN, Infinity])
      assert.equal(estimate(25, p, 65, 160, kind, trend), undefined);
  }
  const high = { ...p, activity: 3, pace: "moderate" };
  const capped = estimate(25, high, 85, 180, "Gain weight", 0);
  assert.equal(capped.targets[0] - capped.base, 300);
});
