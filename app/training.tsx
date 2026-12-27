"use client";
import { MuscleMap } from "./muscle-map";
import { useState } from "react";
import {
  Data,
  Session,
  Split,
  days,
  date,
  session,
  short,
  exercises,
  library,
  volume,
  nextLift,
  type LiftTarget,
} from "../lib/model";
import { lifts } from "../lib/lifts";
import { ask, jpeg, pdf } from "../lib/client";
import { Button, Plot, Timer } from "./widgets";
import { Dumbbell, Plus, Trash2, Clock3, Trophy } from "lucide-react";
export function Planner({
  split,
  onSave,
}: {
  split: Split[];
  onSave: (split: Split[]) => void;
}) {
  const [routine, set] = useState(split),
    [i, day] = useState(1),
    [q, search] = useState(""),
    [tier, filterTier] = useState("All"),
    [message, say] = useState(""),
    [file, upload] = useState<File>(),
    [text, write] = useState(""),
    [loading, wait] = useState(false);
  const a = routine[i];
  const patch = (x: Partial<Split>) =>
    set(routine.map((p, j) => (j === i ? { ...p, ...x } : p)));
  async function scan() {
    wait(true);
    say("");
    try {
      const pages: { text: string; image?: string }[] =
        file?.type === "application/pdf"
          ? await pdf(file)
          : [{ text, image: file ? await jpeg(file) : undefined }];
      const next = days.map(() => ({ name: "", moves: [] as string[] }));
      for (const p of pages) {
        const v = await ask(
          "split",
          "Library: " + exercises.join(", ") + "\nRoutine: " + p.text,
          p.image,
        );
        for (const row of v.days) {
          if (
            !Number.isInteger(row.day) ||
            !next[row.day] ||
            !Array.isArray(row.moves)
          )
            continue;
          const s = next[row.day];
          s.name = String(row.name || "Training");
          s.moves = Array.from(new Set([...s.moves, ...row.moves.map(String)]));
        }
      }
      if (next.every((x) => !x.moves.length))
        throw Error("No exercises found.");
      set(next);
      day(next.findIndex((x) => x.moves.length > 0));
      say(
        "Review all days before saving. Replace unmatched names using the library.",
      );
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <details>
        <summary>Import a routine with AI</summary>
        <div className="stack">
          <p>
            An external AI service processes your selected file or text. Remove personal
            details first. A scan replaces this draft.
          </p>
          <textarea
            placeholder="Paste weekly plan"
            onChange={(e) => write(e.target.value)}
          />
          <input
            type="file"
            accept="image/*,application/pdf"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          <button
            className="outline"
            disabled={loading || (!file && !text)}
            onClick={scan}
          >
            {loading ? "Reading…" : "Scan routine"}
          </button>
        </div>
      </details>
      {message && <p>{message}</p>}
      <div className="days">
        {days.map((x, j) => (
          <button
            key={x}
            className={j === i ? "active" : ""}
            onClick={() => day(j)}
          >
            {x}
            <small>{routine[j].moves.length || "Rest"}</small>
          </button>
        ))}
      </div>
      <button
        className="outline"
        aria-pressed={a.name === "Rest day" && !a.moves.length}
        onClick={() => {
          if (
            a.moves.length &&
            !confirm(
              "Clear these exercises and make every " +
                days[i] +
                " a rest day?",
            )
          )
            return;
          patch({ name: "Rest day", moves: [] });
          search("");
          filterTier("All");
        }}
      >
        {a.name === "Rest day" && !a.moves.length
          ? "Rest day selected"
          : "Set as rest day"}
      </button>
      <input
        placeholder="Day name, e.g. Push day"
        value={a.name}
        onChange={(e) => patch({ name: e.target.value })}
      />
      {a.moves.map((m) => (
        <button
          className="row"
          key={m}
          onClick={() => patch({ moves: a.moves.filter((x) => x !== m) })}
        >
          {m}
          {!exercises.includes(m) && " (unmatched)"}
          <Trash2 size={16} />
        </button>
      ))}
      <input
        placeholder="Find exercise or muscle group"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <label>
        Muscle-growth tier{" "}
        <select value={tier} onChange={(e) => filterTier(e.target.value)}>
          {["All", "S", "A", "B"].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <small>
        Our ratings for the primary muscle: S favors stable, easily loaded
        movements; A is a strong choice; B is more dependent on setup or goals.
        Technique and equipment can change the fit.
      </small>
      <div className="library">
        {Object.entries(library).map(([group, ms]) =>
          ms
            .filter(
              (m) =>
                !a.moves.includes(m) &&
                (tier === "All" || lifts[m].tier === tier) &&
                [m, group, lifts[m].primary, lifts[m].secondary]
                  .join(" ")
                  .toLowerCase()
                  .includes(q.toLowerCase()),
            )
            .map((m) => (
              <button
                className="line"
                key={m}
                onClick={() =>
                  patch({
                    name: a.name === "Rest day" ? "" : a.name,
                    moves: [...a.moves, m],
                  })
                }
              >
                <span>
                  {m}
                  <small style={{ display: "block" }}>
                    {lifts[m].primary} · {lifts[m].tier} tier
                  </small>
                  <small>Also engages {lifts[m].secondary}</small>
                </span>
                <Plus size={14} />
              </button>
            )),
        )}
      </div>
      <Button
        disabled={loading}
        onClick={() => {
          const j = routine.findIndex((x) =>
            x.moves.some((m) => !exercises.includes(m)),
          );
          if (j >= 0) {
            day(j);
            say(
              "Remove unmatched exercises and add their library equivalents.",
            );
            return;
          }
          onSave(
            routine.map((x) => ({
              ...x,
              name: x.moves.length ? x.name.trim() || "Strength" : "Rest day",
            })),
          );
        }}
      >
        Save weekly split
      </Button>
    </>
  );
}
type Props = {
  d: Data;
  s: string;
  split: Split;
  z?: Session;
  setSession: (z: Session) => Promise<boolean>;
  plan: () => void;
  resting: boolean;
  toggleRest: () => Promise<boolean>;
};
export function Training({
  d,
  s,
  split,
  z,
  setSession,
  plan,
  resting,
  toggleRest,
}: Props) {
  const history = Object.entries(d.sessions)
    .sort(([a], [b]) => a.localeCompare(b))
    .filter(([a, x]) => a <= s && x.done);
  const [move, choose] = useState(split.moves[0] || exercises[0]),
    [rest, time] = useState(90),
    [extra, add] = useState(exercises[0]);
  const points = history
    .filter(([, x]) => x.sets[move]?.length)
    .map(
      ([a, x]) =>
        [a, Math.max(...x.sets[move].map((v) => v[0]))] as [string, number],
    );
  const patch = (obj: Partial<Session>) => z && setSession({ ...z, ...obj });
  return (
    <>
      <section className="card stack">
        <div className="row">
          <h3>
            <Dumbbell />
            {resting ? "Rest day" : z?.name || split.name || "Rest day"}
          </h3>
          <button className="text" onClick={plan}>
            Weekly split
          </button>
        </div>
        {resting ? (
          <>
            <p>
              {z
                ? "Your workout is paused. Logged sets are saved."
                : "Resting on " +
                  short(s) +
                  ". Your weekly split is unchanged."}
            </p>
            <Button onClick={toggleRest}>Restore workout</Button>
          </>
        ) : (
          <>
            {!z?.done && (z || split.moves.length > 0) && (
              <button className="outline" onClick={toggleRest}>
                Rest this day
              </button>
            )}
            {!z ? (
              <>
                {split.moves.map((m) => (
                  <div key={m}>{m}</div>
                ))}
                <Button
                  onClick={() =>
                    setSession(
                      session(
                        split.moves.length
                          ? split
                          : { name: "Custom workout", moves: [] },
                      ),
                    )
                  }
                >
                  Start workout
                </Button>
              </>
            ) : (
              <>
                <div className="row">
                  <strong>
                    {volume(z)} {d.unit} volume
                  </strong>
                  <span>{Object.values(z.sets).flat().length} sets</span>
                </div>
                {!z.done && (
                  <div className="row rest">
                    <Clock3 />
                    <Timer until={z.until} />
                    <select
                      value={rest}
                      onChange={(e) => time(+e.target.value)}
                    >
                      {[30, 60, 90, 120, 180].map((a) => (
                        <option key={a} value={a}>
                          {a}s
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => patch({ until: Date.now() + rest * 1000 })}
                    >
                      Restart
                    </button>
                    <button onClick={() => patch({ until: 0 })}>Skip</button>
                  </div>
                )}
                {z.moves.map((m) => {
                  const list = z.sets[m] || [],
                    previous = history
                      .filter(([a, b]) => a < s && b.sets[m]?.length)
                      .at(-1)?.[1].sets[m];
                  const suggestion = nextLift(d.sessions, s, m);
                  const base = suggestion.base;
                  const saved = z.targets?.[m];
                  const increase = !saved && suggestion.increase;
                  const goal: LiftTarget = saved || {
                    ...base,
                    weight:
                      increase && base.step
                        ? Number((base.weight + base.step).toFixed(4))
                        : base.weight,
                  };
                  return (
                    <div key={m} className="exercise">
                      <div className="row">
                        <h3>{m}</h3>
                        {!z.done && (
                          <button
                            aria-label={"Remove " + m}
                            className="text"
                            onClick={() => {
                              if (
                                (list.length || z.notes[m] || saved) &&
                                !confirm(
                                  "Remove " +
                                    m +
                                    " and its sets, notes and target for this session?",
                                )
                              )
                                return;
                              const sets = { ...z.sets },
                                notes = { ...z.notes },
                                targets = { ...z.targets };
                              delete sets[m];
                              delete notes[m];
                              delete targets[m];
                              patch({
                                moves: z.moves.filter((name) => name !== m),
                                sets,
                                notes,
                                targets,
                                until: 0,
                              });
                              add(m);
                            }}
                          >
                            <Trash2 size={16} />
                            Remove
                          </button>
                        )}
                      </div>
                      {lifts[m] && (
                        <small>
                          {lifts[m].primary} · {lifts[m].tier} tier for muscle
                          growth · Also engages {lifts[m].secondary}
                        </small>
                      )}
                      <small>
                        Previous ·{" "}
                        {previous?.map(([w, r]) => w + " × " + r).join(", ") ||
                          "First session"}
                      </small>
                      {!z.done && (
                        <details
                          key={JSON.stringify(goal)}
                          open={(increase && !base.step) || undefined}
                        >
                          <summary>
                            Session target · {goal.sets} × {goal.reps} at{" "}
                            {goal.weight} {d.unit}
                          </summary>
                          <form
                            className="stack"
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              const weight = Number(f.get("targetWeight"));
                              const step =
                                Number(f.get("step")) ||
                                (increase && !base.step && weight > base.weight
                                  ? Number((weight - base.weight).toFixed(4))
                                  : undefined);
                              patch({
                                targets: {
                                  ...z.targets,
                                  [m]: {
                                    weight,
                                    reps: Number(f.get("targetReps")),
                                    sets: Number(f.get("targetSets")),
                                    step,
                                  },
                                },
                              });
                            }}
                          >
                            {increase && (
                              <small>
                                {base.step
                                  ? "Target met twice. Suggested weight includes your saved step."
                                  : "Target met twice. Enter the next available weight to remember the increase for this exercise."}
                              </small>
                            )}
                            <label>
                              Target weight ({d.unit})
                              <input
                                type="number"
                                min="0"
                                step="any"
                                required
                                name="targetWeight"
                                defaultValue={goal.weight}
                              />
                            </label>
                            <label>
                              Sets
                              <input
                                type="number"
                                required
                                min="1"
                                name="targetSets"
                                defaultValue={goal.sets}
                              />
                            </label>
                            <label>
                              Reps per set
                              <input
                                type="number"
                                required
                                min="1"
                                name="targetReps"
                                defaultValue={goal.reps}
                              />
                            </label>
                            <label>
                              Weight step ({d.unit})
                              <input
                                type="number"
                                min="0"
                                step="any"
                                name="step"
                                defaultValue={goal.step}
                              />
                            </label>
                            <Button>Save target</Button>
                          </form>
                        </details>
                      )}
                      {list.map(([w, r], i) => (
                        <div className="line" key={i}>
                          Set {i + 1}
                          <strong>
                            {w} {d.unit} × {r}
                          </strong>
                          {!z.done && (
                            <button
                              aria-label="Remove set"
                              onClick={() =>
                                patch({
                                  sets: {
                                    ...z.sets,
                                    [m]: list.filter((_, j) => i !== j),
                                  },
                                })
                              }
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>
                      ))}
                      {z.done ? (
                        <p>{z.notes[m]}</p>
                      ) : (
                        <>
                          <form
                            className="set"
                            key={m + s + JSON.stringify(goal) + list.length}
                            onSubmit={(e) => {
                              e.preventDefault();
                              const f = new FormData(e.currentTarget);
                              const weight = Number(f.get("weight"));
                              const reps = Number(f.get("reps"));
                              const firstTarget =
                                !previous && !saved && !list.length;
                              patch({
                                targets: {
                                  ...z.targets,
                                  [m]: firstTarget
                                    ? { ...goal, weight, reps }
                                    : goal,
                                },
                                sets: {
                                  ...z.sets,
                                  [m]: [...list, [weight, reps]],
                                },
                                until: Date.now() + rest * 1000,
                              });
                            }}
                          >
                            <input
                              name="weight"
                              placeholder={d.unit}
                              type="number"
                              min="0"
                              step="any"
                              required
                              defaultValue={goal.weight}
                            />
                            <input
                              name="reps"
                              placeholder="Reps"
                              type="number"
                              min="1"
                              required
                              defaultValue={goal.reps}
                            />
                            <Button>Log set</Button>
                          </form>
                          <input
                            placeholder="Exercise notes"
                            key={m + s}
                            defaultValue={z.notes[m]}
                            onBlur={(e) => {
                              if (e.target.value !== (z.notes[m] || ""))
                                patch({
                                  notes: { ...z.notes, [m]: e.target.value },
                                });
                            }}
                          />
                        </>
                      )}
                    </div>
                  );
                })}
                {!z.done && (
                  <div className="row">
                    <select
                      aria-label="Exercise to add"
                      value={extra}
                      onChange={(e) => add(e.target.value)}
                    >
                      {exercises.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                    <button
                      disabled={z.moves.includes(extra)}
                      onClick={() => patch({ moves: [...z.moves, extra] })}
                    >
                      Add exercise
                    </button>
                  </div>
                )}
                <Button
                  disabled={!Object.values(z.sets).flat().length}
                  onClick={() => patch({ done: !z.done, until: 0 })}
                >
                  {z.done ? "Reopen workout" : "Finish workout"}
                </Button>
              </>
            )}
          </>
        )}
      </section>
      <MuscleMap workout={z} resting={resting || (!z && !split.moves.length)} />
      <div className="dashboard">
        <section className="card stack">
          <h3>
            <Trophy />
            Best lift ·{" "}
            {points.length
              ? Math.max(...points.map((a) => a[1])) + " " + d.unit
              : "—"}
          </h3>
          <select value={move} onChange={(e) => choose(e.target.value)}>
            {exercises.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <Plot rows={points} unit={d.unit} />
        </section>
        <section className="card stack">
          <h3>Training volume</h3>
          <Plot rows={history.map(([a, x]) => [a, volume(x)])} unit={d.unit} />
        </section>
      </div>
    </>
  );
}
