"use client";
import { useState } from "react";
import { Activity, Calculator, CheckCircle2, CalendarDays } from "lucide-react";
import { type Data, metrics, latest, today, short } from "../lib/model";
import {
  type Profile,
  type Setup,
  activities,
  months,
  bmi,
  height,
  kg,
  weekly,
  estimate,
  version,
} from "../lib/coach";
import { db, profileCall, ask } from "../lib/client";
import { Button, Plot } from "./widgets";
type Props = {
  d: Data;
  profile: Profile;
  save: (body: Data) => Promise<boolean>;
  updateProfile: (p: Profile) => void;
  busy: boolean;
  initial?: boolean;
};
export function BodyTrend({
  d,
  profile,
  day,
  setup,
}: {
  d: Data;
  profile: Profile;
  day: string;
  setup: () => void;
}) {
  const p = d.nutrition,
    birth = profile.dob;
  const points = Object.entries(d.weights)
    .filter(([s]) => s <= day)
    .sort()
    .flatMap(([s, w]) => {
      if (!p || !birth) return [];
      const value = bmi(kg(w, d.unit), height(p, s), months(birth, s), p.sex);
      return value ? [{ s, ...value }] : [];
    });
  const last = points.at(-1);
  return (
    <section className="card stack">
      <div className="row">
        <h3>
          <Activity />
          Body mass index
        </h3>
        <button className="coach-link" onClick={setup}>
          {p ? "Edit height" : "Set up BMI"}
        </button>
      </div>
      {last ? (
        <>
          <div className="row">
            <h2>{last.value.toFixed(1)}</h2>
            <strong>{last.label}</strong>
          </div>
          <small>
            {last.s} · BMI is a screening measure. It cannot distinguish muscle
            from fat.
          </small>
          {points.length > 1 && (
            <Plot
              rows={points.map((x) => [x.s, Number(x.value.toFixed(1))])}
              unit="BMI"
            />
          )}
          <details>
            <summary>Measurement history</summary>
            {points
              .slice()
              .reverse()
              .map((x) => (
                <p key={x.s}>
                  {x.s} · {x.value.toFixed(1)} · {x.label}
                </p>
              ))}
          </details>
        </>
      ) : (
        <p>
          {birth && months(birth, day) < 24
            ? "Growth tracking only before age two."
            : "Record a height effective on or before a weigh-in to see your BMI trend."}
        </p>
      )}
    </section>
  );
}
export function FinishDay({
  d,
  day,
  save,
  busy,
}: {
  d: Data;
  day: string;
  save: Props["save"];
  busy: boolean;
}) {
  const logs = d.meals[day] || [],
    done = d.finished?.[day];
  if (!logs.length) return null;
  const usual = Object.keys(d.finished || {})
    .filter((k) => k < day)
    .sort()
    .slice(-14)
    .map((k) => d.meals[k]?.length || 0);
  const hour = Number(
    new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      timeZone: d.zone,
      hourCycle: "h23",
    }).format(new Date()),
  );
  const prompt =
    day < today(d.zone) ||
    hour >= 20 ||
    (hour >= 17 &&
      usual.length >= 3 &&
      logs.length >= usual.reduce((a, b) => a + b, 0) / usual.length);
  const incomplete = logs.some((m) => m.mac.some((n) => n == null));
  return (
    <section className="card stack">
      <div className="row">
        <h3>
          <CheckCircle2 />
          {done
            ? "Day confirmed"
            : prompt
              ? "Finished logging?"
              : "Daily food log"}
        </h3>
        <small>{short(day)}</small>
      </div>
      <p>
        {logs.length} entries ·{" "}
        {done
          ? "Editing food will reopen this day."
          : "Confirm only after logging everything you ate today."}
      </p>
      {incomplete && (
        <small>
          Some nutrients are unknown. This day won’t be used for target changes.
        </small>
      )}
      <button
        className="outline"
        disabled={busy}
        onClick={() => {
          const finished = { ...d.finished };
          if (done) delete finished[day];
          else
            finished[day] = {
              time: new Date().toISOString(),
              revision: d.mealRevision?.[day] || 0,
            };
          save({ ...d, finished });
        }}
      >
        {done ? "Still logging" : "Confirm finished day"}
      </button>
    </section>
  );
}
export function NutritionCoach({
  d,
  profile,
  save,
  updateProfile,
  busy,
  initial,
}: Props) {
  const t = today(d.zone),
    p = d.nutrition,
    g = latest(d.goals, t),
    birth = profile.dob,
    age = birth ? Math.floor(months(birth, t) / 12) : -1;
  const report = weekly(d, t);
  const [editing, edit] = useState(!!initial),
    [msg, say] = useState(""),
    [working, wait] = useState(false),
    [custom, customize] = useState(false),
    [mode, choose] = useState<"start" | "week" | null>(
      report.ready && profile.stage >= 2 ? "week" : null,
    ),
    [explanation, explain] = useState("");
  const weight = Object.entries(d.weights)
    .filter(([day]) => day <= t)
    .sort()
    .at(-1)?.[1];
  const h = p ? height(p, t) : undefined,
    adult =
      age >= 20 && age <= 100 && profile.role === "self" && !profile.dependent;
  const weeklyMode = mode === "week";
  const targetReached = !!(
    g.target &&
    weight &&
    ((g.kind === "Lean down" && weight <= g.target) ||
      (["Build muscle", "Gain weight"].includes(g.kind) && weight >= g.target))
  );
  const suggestion =
    adult &&
    p?.eligible === true &&
    !targetReached &&
    p &&
    h &&
    weight &&
    profile.stage >= (weeklyMode ? 2 : 1) &&
    (!weeklyMode || report.ready)
      ? estimate(
          age,
          p,
          kg(weeklyMode ? report.weight : weight, d.unit),
          h,
          g.kind,
          weeklyMode ? report.trend : undefined,
        )
      : undefined;
  const safe = async (task: () => Promise<void>) => {
    if (working || busy) return;
    wait(true);
    say("");
    try {
      await task();
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  };
  const disabled = busy || working;
  function select(m: typeof mode) {
    choose(m);
    customize(false);
    say("");
    explain("");
  }
  return (
    <section className="card stack coach">
      <div className="row">
        <h3>
          <Calculator />
          Nutrition & BMI
        </h3>
        {p && !editing && (
          <button
            className="coach-link"
            onClick={() => {
              edit(true);
              select(null);
            }}
          >
            Edit profile
          </button>
        )}
      </div>
      {editing ? (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              v = (k: string) => String(f.get(k) || "");
            safe(async () => {
              const dob = birth || v("dob"),
                date = v("since");
              if (date < dob || date > t || dob > t)
                throw Error("Check your measurement dates.");
              if (!birth && db && months(dob, t) < 216)
                throw Error("A guardian needs to set up a supervised profile.");
              const nutrition: Setup = {
                sex: v("sex") as Setup["sex"],
                activity: Number(v("activity")),
                heights: { ...p?.heights, [date]: Number(v("cm")) },
                days: v("days") ? Number(v("days")) : undefined,
                minutes: v("minutes") ? Number(v("minutes")) : undefined,
                eligible: !!v("eligible"),
                pace: v("pace") as Setup["pace"],
              };
              if (!birth) {
                if (
                  db &&
                  !confirm(
                    "Confirm birth date " +
                      dob +
                      ". Changes require account support.",
                  )
                )
                  return;
                if (!db) localStorage.setItem("op-dob", dob);
                updateProfile(
                  db
                    ? await profileCall("register", { dob, zone: d.zone })
                    : { ...profile, dob },
                );
              }
              if (await save({ ...d, nutrition })) {
                edit(false);
                select("start");
                say("Profile saved. Your daily targets are unchanged.");
              }
            });
          }}
        >
          <div className="fields">
            <label>
              Date of birth
              <input
                type="date"
                name="dob"
                required
                readOnly={!!birth}
                defaultValue={birth || ""}
                max={t}
              />
            </label>
            <label>
              Sex for reference tables
              <select required name="sex" defaultValue={p?.sex || ""}>
                <option value="" disabled>
                  Select
                </option>
                <option value="M">Male</option>
                <option value="F">Female</option>
              </select>
            </label>
            <label>
              Height (cm)
              <input
                type="number"
                min="25"
                max="280"
                step="0.1"
                required
                name="cm"
                defaultValue={h}
              />
            </label>
            <label>
              Height effective from
              <input
                type="date"
                name="since"
                required
                max={t}
                defaultValue={t}
              />
            </label>
          </div>
          <small>
            Choose an existing date to correct a height, or a new date to record
            growth. Earlier weigh-ins keep the height recorded then.
          </small>
          {p && (
            <details>
              <summary>Height history</summary>
              {Object.entries(p.heights)
                .sort()
                .map(([day, cm]) => (
                  <p key={day}>
                    {day} · {cm} cm
                  </p>
                ))}
            </details>
          )}
          {profile.role === "self" && (
            <>
              <label>
                Usual activity including training
                <select
                  name="activity"
                  required
                  defaultValue={p?.activity ?? ""}
                >
                  <option disabled value="">
                    Select activity
                  </option>
                  {activities.map((a, i) => (
                    <option key={a} value={i}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                Include exercise in your usual activity level. It won’t be
                counted twice.
              </small>
              <details>
                <summary>Training and pace · optional</summary>
                <div className="fields">
                  <label>
                    Training days per week
                    <input
                      type="number"
                      name="days"
                      min="0"
                      max="7"
                      defaultValue={p?.days}
                    />
                  </label>
                  <label>
                    Minutes per workout
                    <input
                      type="number"
                      name="minutes"
                      min="1"
                      max="600"
                      defaultValue={p?.minutes}
                    />
                  </label>
                  <label>
                    Preferred pace
                    <select name="pace" defaultValue={p?.pace}>
                      <option value="gradual">Gradual</option>
                      <option value="moderate">Moderate</option>
                    </select>
                  </label>
                </div>
              </details>
              <label className="inline">
                <input
                  type="checkbox"
                  name="eligible"
                  defaultChecked={p?.eligible}
                />
                I’m 20 or older, not pregnant or breastfeeding, and not
                following a clinician-managed diet.
              </label>
              <small>
                Leave unchecked for tracking only. Your birth date stays out of
                AI requests.
              </small>
            </>
          )}
          <Button disabled={disabled}>Save profile</Button>
          <button type="button" onClick={() => edit(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <>
          {!p ? (
            <>
              <p>
                Add a height to track BMI. The experimental nutrition calculator
                is for invited testers aged 20–100.
              </p>
              <Button onClick={() => edit(true)}>Set up nutrition & BMI</Button>
            </>
          ) : (
            <>
              <p>
                {g.kind} · {h} cm {adult ? " · " + activities[p.activity] : ""}
              </p>
              {!adult || !p.eligible ? (
                <small>
                  Tracking only. Estimates require age 20–100 and eligibility
                  confirmation under Edit profile.
                </small>
              ) : profile.stage === 0 ? (
                <small>
                  Personalized estimates are off for this profile. You can set
                  manual targets under Edit goal.
                </small>
              ) : (
                <>
                  <small>
                    Experimental estimates · These targets haven’t been
                    independently reviewed. They may differ from your needs.
                    Your targets stay unchanged until you accept or save edits.
                  </small>
                  <Button onClick={() => select("start")}>
                    Calculate my nutrition
                  </Button>
                  {profile.stage >= 2 && (
                    <div className="stack coach-review">
                      <h3>
                        <CalendarDays />
                        Weekly review
                      </h3>
                      <small>
                        {report.start} – {report.end}
                      </small>
                      <strong>{report.confirmed}/7 complete days</strong>
                      {report.averageIntake != null && (
                        <small>
                          {report.averageIntake} kcal/day on confirmed days
                        </small>
                      )}
                      <p>
                        {report.delta === null
                          ? "Waiting for comparable weights"
                          : (report.delta > 0 ? "+" : "") +
                            Number(report.delta.toFixed(2)) +
                            " " +
                            d.unit +
                            " · " +
                            report.dates.map((v) => v.join(", ")).join(" → ")}
                      </p>
                      {report.ready ? (
                        <button
                          className="outline"
                          onClick={() => select("week")}
                        >
                          Review updated estimate
                        </button>
                      ) : (
                        <small>
                          {d.coachHistory?.[report.end]
                            ? "Review complete."
                            : report.confirmed < 7
                              ? "Confirm each day and fill missing nutrients before changing targets."
                              : !report.aligned
                                ? "Intake differs from your current target. Review your log before adjusting."
                                : report.delta === null
                                  ? "Keep logging on your usual schedule."
                                  : "Wait for a full week on your current goal."}
                        </small>
                      )}
                    </div>
                  )}
                  {mode &&
                    (suggestion ? (
                      <form
                        key={mode + String(custom) + suggestion.targets.join()}
                        className="stack coach-review"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          safe(async () => {
                            if (db) {
                              const current = await profileCall("info", {
                                id: profile.id,
                              });
                              if (
                                current.stage < (weeklyMode ? 2 : 1) ||
                                current.role !== "self" ||
                                current.dob !== birth
                              )
                                throw Error(
                                  "Access changed. Reload your journal.",
                                );
                            }
                            if (today(d.zone) !== t)
                              throw Error("Start a new review for today.");
                            const targets = custom
                              ? metrics.map((k) => Number(f.get(k)))
                              : suggestion.targets;
                            const entry = {
                              time: new Date().toISOString(),
                              targets,
                              version,
                              action: custom ? "Customized" : "Accepted",
                            };
                            const saved = await save({
                              ...d,
                              goals: [
                                ...d.goals,
                                {
                                  ...g,
                                  targets,
                                  since: t,
                                  reason: entry.action + " · " + version,
                                },
                              ],
                              coachHistory: {
                                ...d.coachHistory,
                                [weeklyMode ? report.end : entry.time]: entry,
                              },
                            });
                            if (saved) {
                              select(null);
                              say("Updated targets from " + short(t) + ".");
                            }
                          });
                        }}
                      >
                        <h3>Estimated maintenance</h3>
                        <h2>{suggestion.base.toLocaleString()} kcal/day</h2>
                        <small>
                          {activities[p.activity]} · {g.kind} · {p.pace} pace.{" "}
                          Estimates use your weight, height, age and activity.{" "}
                          {weeklyMode
                            ? "Recalculated from the latest completed interval."
                            : ""}
                        </small>
                        <p>
                          {suggestion.targets[0] === suggestion.base
                            ? "Maintenance estimate"
                            : Math.abs(
                                suggestion.targets[0] - suggestion.base,
                              ) +
                              " kcal " +
                              (suggestion.targets[0] > suggestion.base
                                ? "above"
                                : "below") +
                              " maintenance for " +
                              g.kind.toLowerCase()}
                          .
                        </p>
                        <small>
                          Protein reflects weight and goal. Fat supplies about
                          30% of energy, carbs fill the balance and fiber
                          follows age and sex reference values.
                        </small>
                        <div className="target-row">
                          <small>Daily target</small>
                          <small>Current</small>
                          <small>{custom ? "Custom" : "Suggested"}</small>
                        </div>
                        {metrics.map((k, i) => (
                          <div className="target-row" key={k}>
                            <span>
                              {k} {i ? "(g)" : "(kcal)"}
                            </span>
                            <span>{g.targets[i] || "—"}</span>
                            {custom ? (
                              <input
                                aria-label={"Custom " + k}
                                type="number"
                                name={k}
                                min="0"
                                required
                                defaultValue={suggestion.targets[i]}
                              />
                            ) : (
                              <strong>{suggestion.targets[i]}</strong>
                            )}
                          </div>
                        ))}
                        <Button disabled={disabled}>
                          {custom ? "Save custom targets" : "Accept targets"}
                        </Button>
                        <button
                          type="button"
                          className="outline"
                          onClick={() => customize(!custom)}
                        >
                          {custom ? "Reset to suggestion" : "Customize"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            select(null);
                            say("Current targets kept.");
                          }}
                        >
                          Keep current targets
                        </button>
                      </form>
                    ) : (
                      <p>
                        No automatic change available for this profile or trend.
                        Review your details or keep your manual targets.
                      </p>
                    ))}
                  {db && profile.stage >= 2 && (
                    <button
                      className="coach-link"
                      disabled={disabled}
                      onClick={() =>
                        safe(async () => {
                          const r = await ask(
                            "goal",
                            JSON.stringify({
                              goal: g.kind,
                              activity: activities[p.activity],
                              trainingDays: p.days,
                              minutes: p.minutes,
                            }),
                          );
                          explain(String(r.text || ""));
                        })
                      }
                    >
                      Ask Groq for habit tips using goal and activity
                    </button>
                  )}
                  {explanation && <p>{explanation}</p>}
                </>
              )}
            </>
          )}
        </>
      )}
      {msg && <p role="status">{msg}</p>}
    </section>
  );
}
