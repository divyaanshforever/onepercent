"use client";
import { NutritionCoach, BodyTrend, FinishDay } from "./nutrition-coach";
import { CoachChat } from "./coach-chat";
import { Family, Join } from "./family";
import type { Profile } from "../lib/coach";
import { useState, useEffect, FormEvent } from "react";
import {
  LayoutDashboard,
  Scale,
  Utensils,
  Dumbbell,
  Target,
  ChartNoAxesCombined,
  Settings2,
  Plus,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  X,
  Check,
  ArrowDownRight,
  Flame,
  ClipboardList,
  ChevronRight as Next,
  Clock3,
  Trash2,
  Camera,
  Sparkles,
  Leaf,
  Pill,
  CircleCheck,
  Menu,
  ArrowRight,
  Activity,
  History,
} from "lucide-react";
import { motion, MotionConfig, useReducedMotion } from "motion/react";
import { WeekStrip, GoalLink, useSheetFocus } from "./overview";
const sections = [
  "overview",
  "weight",
  "nutrition",
  "workouts",
  "goals",
  "review",
  "coach",
];
import { ThemeToggle } from "./theme";
import { Brand } from "./brand";
import {
  Data,
  Food,
  Goal,
  Habit,
  Plan,
  Split,
  Session,
  Review,
  days,
  metrics,
  exercises,
  date,
  shift,
  short,
  today,
  id,
  due,
  total,
  latest,
  saveFood,
  score,
  volume,
  fresh,
  sample,
  session,
} from "../lib/model";
import { scanFoods, unusedPhotos } from "../lib/model";
import { db, ask, jpeg, storePhoto } from "../lib/client";
import { Button, Nutrition, Plot, Timer } from "./widgets";
import { MuscleMap } from "./muscle-map";
import { Planner, Training } from "./training";
const nav = [
  "Overview",
  "Weight",
  "Nutrition",
  "Workouts",
  "Goals",
  "Monthly review",
  "AI Coach",
];
const icons = [
  LayoutDashboard,
  Scale,
  Utensils,
  Dumbbell,
  Target,
  ChartNoAxesCombined,
  Sparkles,
];
const opts = ["Build muscle", "Lean down", "Gain weight", "Maintain weight"];
const sum = (a: number) => +a.toFixed(1);
const labels = [
  "Weight",
  "Meal",
  "Routine item",
  "Workout",
  "Profile",
  "Goal",
  "Weekly split",
  "Quick log",
  "Settings",
  "Photo",
];
function journalLocation(start: string, t: string) {
  const query = new URLSearchParams(location.search);
  const page = Math.max(0, sections.indexOf(query.get("view") || ""));
  const day = query.get("day");
  const offset =
    page < 4 &&
    day &&
    /^\d{4}-\d{2}-\d{2}$/.test(day) &&
    day >= start &&
    day <= t &&
    shift(day, 0) === day
      ? Math.round((+date(day) - +date(t)) / 86400000)
      : 0;
  return { page, offset };
}
type Props = {
  profile: Profile;
  updateProfile: (p: Profile) => void;
  d: Data;
  save: (body: Data) => Promise<boolean>;
  busy: boolean;
};
export default function Journal({
  d,
  save,
  busy,
  profile,
  updateProfile,
}: Props) {
  const canChat =
    profile.stage >= 2 &&
    profile.role === "self" &&
    !profile.dependent &&
    (!db || !!profile.dob);
  const [setup, setSetup] = useState(false);
  const goSetup = () => {
    setSetup(true);
    route(4);
    window.scrollTo(0, 0);
  };
  const reduce = useReducedMotion();
  const [initial] = useState(() =>
    journalLocation(d.plans[0].since, today(d.zone)),
  );
  const [page, go] = useState(initial.page),
    [modal, show] = useState(-1),
    [offset, setOffset] = useState(initial.offset),
    [range, period] = useState(30),
    [menu, toggle] = useState(false),
    [err, say] = useState(""),
    [working, wait] = useState(false),
    [clock, tick] = useState(0);
  const [draft, setDraft] = useState<ReturnType<typeof scanFoods>>([]),
    [food, F] = useState<Food>(),
    [img, I] = useState(""),
    [photo, P] = useState(""),
    [edit, E] = useState<Habit>();
  useEffect(() => {
    let i = setInterval(() => tick((x) => x + 1), 30000);
    return () => clearInterval(i);
  }, []);
  const t = today(d.zone),
    s = shift(t, offset),
    p = latest(d.plans, s) ?? d.plans[0],
    g = latest(d.goals, t),
    ms = d.meals[s] || [],
    tasks = due(d, s),
    done = tasks.filter((x) => x.done).length;
  const split = p.split[date(s).getDay()],
    z = d.sessions[s],
    resting = !!d.restDays?.[s],
    w = Object.entries(d.weights)
      .sort(([a], [b]) => a.localeCompare(b))
      .filter(([a]) => a <= s),
    current = w.at(-1)?.[1],
    rows = w.filter(([a]) => a >= shift(s, 1 - range)),
    delta = sum((current || 0) - (rows[0]?.[1] || current || 0)),
    totals = total(ms);
  const [month, setMonth] = useState(t.slice(0, 7)),
    first = month + "-01",
    last = shift(shift(first, 32).slice(0, 7) + "-01", -1),
    report = score(d, first, last < t ? last : t);
  const start = d.plans[0].since,
    progress = (v: number) =>
      g.target > 0 && g.target !== g.start
        ? Math.max(
            0,
            Math.min(
              100,
              Math.round((100 * (v - g.start)) / (g.target - g.start)),
            ),
          )
        : null;
  const week = shift(t, -((date(t).getDay() + 6) % 7)),
    from = shift(week, -7),
    to = shift(week, -1);
  const active = !d.name ? 4 : modal;
  const [notice, notify] = useState("");
  const [cleanupError, setCleanupError] = useState(false);
  useEffect(() => {
    if (!notice) return;
    const handle = setTimeout(() => notify(""), 2200);
    return () => clearTimeout(handle);
  }, [notice]);
  const historyGoal = latest(d.goals, s) ?? g;
  const lastWeek = w.filter(([day]) => day >= shift(s, -6));
  const avg = lastWeek.length
    ? sum(lastWeek.reduce((v, [, n]) => v + n, 0) / lastWeek.length)
    : null;
  const upcoming =
    page === 1
      ? Array.from({ length: 32 }, (_, i) => shift(t, i)).find((day) =>
          due(d, day).some((a) => a.id === "weight" && !a.done),
        )
      : undefined;

  useSheetFocus(active, menu);
  useEffect(
    () => () => {
      if (photo.startsWith("blob:")) URL.revokeObjectURL(photo);
    },
    [photo],
  );
  useEffect(() => {
    if (active !== 9) P("");
  }, [active]);
  const [remainingOnly, filterTasks] = useState(false);
  const selectDate = (day: string) =>
    setOffset(Math.round((+date(day) - +date(t)) / 86400000));
  const open = (n: number) => {
    say("");
    setDraft([]);
    I("");
    F(undefined);
    E(undefined);
    show(n);
    toggle(false);
  };
  function route(i: number) {
    if (i !== page) {
      const url = new URL(location.href);
      if (i === 0) url.searchParams.delete("view");
      else url.searchParams.set("view", sections[i]);
      history.pushState(null, "", url);
    }
    go(i);
    if (i >= 4) setOffset(0);
    open(-1);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    function restore() {
      const loc = journalLocation(start, t);
      go(loc.page);
      setOffset(loc.offset);
      open(-1);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [t, start]);
  useEffect(() => {
    const url = new URL(location.href);
    if (
      page !== Math.max(0, sections.indexOf(url.searchParams.get("view") || ""))
    )
      return;
    if (offset && page < 4) url.searchParams.set("day", s);
    else url.searchParams.delete("day");
    if (location.href !== url.href) history.replaceState(null, "", url);
    document.title = "OnePercent — " + nav[page];
  }, [page, s, offset]);
  useEffect(() => {
    const wide = matchMedia("(min-width:961px)");
    const close = () => {
      if (wide.matches) toggle(false);
    };
    wide.addEventListener("change", close);
    return () => wide.removeEventListener("change", close);
  }, []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !working) open(-1);
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [working]);
  async function run(fn: () => Promise<void>) {
    if (working || busy) return;
    wait(true);
    say("");
    try {
      await fn();
    } catch (e: any) {
      say(e.message || "Please try again.");
    } finally {
      wait(false);
    }
  }
  async function commit(changes: Partial<Data>) {
    if (await save({ ...d, ...changes })) {
      if (active === 0)
        notify(
          d.weights[s] && !changes.weights?.[s]
            ? "Weigh-in removed"
            : "Weight saved for " + short(s),
        );
      if ([2, 5, 6].includes(active)) notify(labels[active] + " saved");
      open(-1);
    }
  }
  const plans = (changes: Partial<Plan>) => [
    ...d.plans.filter((x) => x.since !== t),
    { ...latest(d.plans, t), ...changes, since: t },
  ];
  const meals = (list: Food[]) => ({ ...d.meals, [s]: list });
  const setSession = (a: Session) =>
    save({ ...d, sessions: { ...d.sessions, [s]: a } });
  function changeTask(task: (typeof tasks)[number]) {
    if (task.id === "weight") return open(0);
    if (task.id === "workout") {
      route(3);
      window.scrollTo(0, 0);
      return;
    }
    const h = p.habits.find((x) => x.id === task.id)!;
    if (h.type === "Food")
      return run(async () => {
        await writeMeals(
          task.done ? ms.filter((m) => m.id !== h.id) : saveFood(ms, h),
        );
      });
    const list = d.checks[s] || [];
    return commit({
      checks: {
        ...d.checks,
        [s]: task.done ? list.filter((k) => k !== h.id) : [...list, h.id],
      },
    });
  }
  function editFood(m: Food) {
    open(1);
    F(m);
  }
  async function removeFood(m: Food) {
    if (!confirm("Remove this entry from the food log?")) return;
    await run(async () => {
      await writeMeals(ms.filter((x) => x.id !== m.id));
    });
  }
  async function writeMeals(list: Food[], attach: Food[] = []) {
    const upload = attach.length ? await storePhoto(img) : undefined;
    if (upload) for (const item of attach) item.photo = upload;
    const next = meals(list);
    let saved = false;
    try {
      const finished = { ...d.finished };
      delete finished[s];
      saved = await save({
        ...d,
        meals: next,
        finished,
        mealRevision: {
          ...d.mealRevision,
          [s]: (d.mealRevision?.[s] || 0) + 1,
        },
      });
      return saved;
    } finally {
      const paths = saved ? unusedPhotos(ms, next) : upload ? [upload] : [];
      if (db && paths.length) {
        try {
          const { error } = await db.storage.from("meals").remove(paths);
          if (error) setCleanupError(true);
        } catch {
          setCleanupError(true);
        }
      }
    }
  }
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget,
      f = new FormData(form),
      str = (k: string) => String(f.get(k) ?? "").trim(),
      num = (k: string) => Number(str(k)),
      mac = metrics.map((k) => (str(k) ? num(k) : null));
    run(async () => {
      if (active === 0)
        return commit({ weights: { ...d.weights, [s]: num("weight") } });
      if (active === 4 || active === 5) {
        const goal = {
          since: t,
          kind: str("kind"),
          start:
            active === 4
              ? num("weight")
              : d.weights[Object.keys(d.weights).sort().at(-1)!] || g.start,
          target: num("target"),
          targets: mac.map((x) => x || 0),
          focus: str("focus"),
        };
        if (active === 4) {
          if (!str("name")) throw Error("Please enter your name.");
          const v = fresh(str("zone"));
          v.name = str("name");
          v.unit = str("unit");
          v.weights[v.plans[0].since] = goal.start;
          v.goals = [{ ...goal, since: v.plans[0].since }];
          v.plans[0].cadence = str("cadence");
          if (str("setupCoach")) {
            if (await save(v)) {
              open(-1);
              goSetup();
            }
            return;
          }
          return commit(v);
        }
        return commit({
          goals: [...d.goals, goal],
          plans: plans({ cadence: str("cadence") }),
        });
      }
      if (active === 1 || active === 2) {
        if (active === 1 && draft.length) {
          const extra = draft.flatMap(({ include, id }, i) => {
            if (!include) return [];
            const prefix = i + "-";
            const name = str(prefix + "name");
            if (!name) throw Error("Enter a food name.");
            return [
              {
                id,
                name,
                qty: num(prefix + "qty"),
                items: str(prefix + "items"),
                micro: str(prefix + "micro"),
                mac: metrics.map((k) =>
                  str(prefix + k) ? num(prefix + k) : null,
                ),
              },
            ];
          });
          if (!extra.length) return open(-1);
          if (
            await writeMeals([...ms, ...extra], img && str("keep") ? extra : [])
          ) {
            notify("Meal saved for " + short(s));
            open(-1);
          } else say("Couldn’t save. Review your connection and retry.");
          return;
        }
        const old = food;
        const item: Food = {
          id: old?.id || edit?.id || id(),
          name: str("name"),
          mac,
          qty: num("qty"),
          micro: str("micro"),
          items: str("items"),
        };
        if (!item.name) throw Error("Enter a name.");
        if (active === 2) {
          const h = { ...item, type: str("type") as Habit["type"] };
          return commit({
            plans: plans({
              habits: [...p.habits.filter((a) => a.id !== h.id), h],
            }),
          });
        }
        item.photo = str("removePhoto") ? undefined : old?.photo;
        if (
          await writeMeals(saveFood(ms, item), img && str("keep") ? [item] : [])
        ) {
          notify("Meal saved for " + short(s));
          open(-1);
        }
      }
    });
  }
  const action = (n: number, name: string) => (
    <Button onClick={() => open(n)}>
      <Plus size={17} />
      {name}
    </Button>
  );
  const link = (n: number) => (
    <button
      className="jump"
      aria-label={"Open " + nav[n]}
      onClick={() => route(n)}
    >
      <ArrowUpRight size={18} />
    </button>
  );
  const dayPicker = (
    <div className="picker">
      {offset !== 0 && (
        <button className="today" onClick={() => setOffset(0)}>
          Today
        </button>
      )}
      <button
        disabled={s <= start}
        aria-label="Previous day"
        onClick={() => setOffset(offset - 1)}
      >
        <ChevronLeft />
      </button>
      <label>
        <CalendarDays size={16} />
        {new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }).format(date(s))}
        <input
          type="date"
          min={start}
          max={t}
          value={s}
          onChange={(e) => {
            const v = e.target.value;
            if (v >= start && v <= t)
              setOffset(Math.round((+date(v) - +date(t)) / 86400000));
          }}
        />
      </label>
      <button
        aria-label="Next day"
        disabled={!offset}
        onClick={() => setOffset(offset + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  const weight = (
    <section className="card forest">
      <svg className="contours" aria-hidden="true" viewBox="0 0 400 150">
        {Array.from({ length: 25 }, (_, i) => (
          <path
            key={i}
            d="M0 160 C 110 155 145 5 240 48 S 372 52 411 -10"
            transform={"translate(0 " + (i * 5 - 69) + ")"}
          />
        ))}
      </svg>
      <div className="row">
        <h3>
          <Scale />
          {page === 0 ? (
            <button className="weight-link" onClick={() => route(1)}>
              Body weight <ArrowUpRight size={15} />
            </button>
          ) : (
            "Body weight"
          )}
        </h3>
        <div className="segments">
          {[7, 30, 90].map((n) => (
            <button
              key={n}
              aria-pressed={range === n}
              className={range === n ? "chosen" : ""}
              onClick={() => period(n)}
            >
              {n}D
            </button>
          ))}
        </div>
      </div>
      <div className="reading">
        {current ?? "—"} <span>{d.unit}</span>
        {rows.length <= 1 && current && (
          <small>
            {w.at(-1)?.[0] === t
              ? "Logged today"
              : "Last log · " + short(w.at(-1)![0])}
          </small>
        )}
        {rows.length > 1 && (
          <small>
            {delta < 0 ? (
              <ArrowDownRight />
            ) : delta > 0 ? (
              <ArrowUpRight />
            ) : null}
            {delta === 0 ? "No change" : Math.abs(delta) + " " + d.unit} ·{" "}
            {range}d
          </small>
        )}
      </div>
      {rows.length === 1 ? (
        <div className="first-entry">
          <Activity size={22} />
          Your trend starts here.<span>Log another weigh-in to compare.</span>
        </div>
      ) : (
        <Plot rows={rows} unit={d.unit} dark />
      )}
      <div className="row chartfoot">
        <span>
          <Target /> Goal{" "}
          <b>
            {historyGoal.target ? historyGoal.target + " " + d.unit : "Not set"}
          </b>
        </span>
        <button onClick={() => open(0)}>
          Log weight <Plus size={15} />
        </button>
      </div>
    </section>
  );
  const nutrients = (
    <section className="card nutritionCard">
      <div className="row">
        <h3>
          <Flame />
          Nutrition
        </h3>
        {page === 0 ? link(2) : action(1, "Meal")}
      </div>
      <Nutrition
        totals={totals}
        targets={historyGoal.targets}
        unknown={metrics.map(
          (_, i) => ms.length > 0 && ms.every((m) => m.mac[i] == null),
        )}
      />
      {ms.some((m) => m.mac.some((x) => x == null)) && (
        <small>
          Known amounts only. Missing values for{" "}
          {metrics
            .filter((_, i) => ms.some((m) => m.mac[i] == null))
            .join(", ")}
          .
        </small>
      )}
      <div className="row chartfoot">
        <span>
          {ms.some((m) => m.mac[0] == null) ? (
            "Calories incomplete"
          ) : historyGoal.targets[0] ? (
            <>
              <b>
                {Math.abs(
                  sum(historyGoal.targets[0] - totals[0]),
                ).toLocaleString()}{" "}
                kcal
              </b>{" "}
              {totals[0] > historyGoal.targets[0] ? "over target" : "remaining"}
            </>
          ) : (
            "No target set"
          )}
        </span>
        <button onClick={() => open(1)}>
          Log meal <Plus size={15} />
        </button>
      </div>
    </section>
  );
  const checklist = (
    <section className="card">
      <div className="row">
        <h3>
          <ClipboardList />
          {offset ? "Daily checklist" : "Today’s checklist"}
        </h3>
        {tasks.length > 0 && (
          <button
            className="task-filter"
            aria-pressed={remainingOnly}
            onClick={() => filterTasks(!remainingOnly)}
          >
            {remainingOnly ? "Show all" : "Remaining"}
          </button>
        )}
      </div>
      {tasks.length > 0 && (
        <div className="task-meter">
          <progress
            value={done}
            max={tasks.length}
            aria-label="Daily progress"
          />
          <small aria-live="polite">
            {done} of {tasks.length} done
          </small>
        </div>
      )}
      <div className="tasklist">
        {remainingOnly && tasks.length > 0 && done === tasks.length && (
          <div className="caught-up">
            <CircleCheck />
            All tasks complete
          </div>
        )}
        {tasks
          .filter((a) => !remainingOnly || !a.done)
          .map((a) => {
            const Icon =
              a.id === "weight"
                ? Scale
                : a.id === "workout"
                  ? Dumbbell
                  : a.cat === "Supplements"
                    ? Pill
                    : Leaf;
            return (
              <button
                key={a.id}
                aria-pressed={a.done}
                className={"task " + (a.done ? "complete" : "")}
                onClick={() => changeTask(a)}
              >
                <motion.span
                  className="box"
                  initial={false}
                  animate={{ scale: a.done && !reduce ? [1, 1.2, 1] : 1 }}
                >
                  {a.done && <Check size={14} />}
                </motion.span>
                <span>{a.name}</span>
                <small>
                  <Icon size={15} />
                  {a.cat}
                </small>
              </button>
            );
          })}
        {!tasks.length && (
          <p>
            No tasks scheduled. Add a daily routine or plan a workout to get
            started.
          </p>
        )}
      </div>
      <button
        className="text"
        onClick={() => {
          if (page === 2) {
            setOffset(0);
            setType("Food");
            open(2);
          } else route(2);
        }}
      >
        {page === 2 ? "Add routine item" : "Manage routine"} <ArrowRight />
      </button>
    </section>
  );
  const toggleRest = () => {
    const restDays = { ...d.restDays };
    if (resting) delete restDays[s];
    else restDays[s] = true;
    return save({
      ...d,
      restDays,
      ...(z && !resting
        ? { sessions: { ...d.sessions, [s]: { ...z, until: 0 } } }
        : {}),
    });
  };
  const workout = (
    <section className="card workout">
      <div className="row">
        <h3>
          <Dumbbell />
          {offset ? "Workout" : "Today’s workout"}
        </h3>
        {link(3)}
      </div>
      {resting ? (
        <div className="stack">
          <h2>Rest day</h2>
          <p>
            {z
              ? "Session paused. Your sets are saved."
              : "Your weekly split is unchanged."}
          </p>
          <Button onClick={toggleRest}>Restore workout</Button>
        </div>
      ) : (
        <>
          <div className="art">
            <div>
              <small>
                {z?.done
                  ? "COMPLETED"
                  : z
                    ? "IN PROGRESS"
                    : split.moves.length
                      ? "STRENGTH"
                      : "RECOVERY"}
              </small>
              <h2>{z?.name || split.name || "Rest day"}</h2>
              <span>{(z || split).moves.length} exercises</span>
            </div>
            <img src="/bell.svg" alt="" />
          </div>
          {(z || split).moves.slice(0, 2).map((m, i) => (
            <div key={m} className="previewMove">
              <small>0{i + 1}</small>
              {m}
            </div>
          ))}
          <Button
            className="w-full mt-4"
            onClick={async () => {
              if (
                !z &&
                split.moves.length &&
                !(await setSession(session(split)))
              )
                return;
              route(3);
            }}
          >
            {z?.done
              ? "View workout"
              : z
                ? "Resume workout"
                : split.moves.length
                  ? "Start workout"
                  : "Open workouts"}{" "}
            <ArrowRight size={17} />
          </Button>
          {!z?.done && (z || split.moves.length > 0) && (
            <button className="text mt-4" onClick={toggleRest}>
              Rest this day
            </button>
          )}
        </>
      )}
    </section>
  );
  const review = "week" + week;
  const meal = food || edit,
    monthW = w.filter(([a]) => a.startsWith(month)),
    endW = w.filter(([a]) => a <= last).at(-1)?.[1],
    mg = latest(d.goals, last);
  const [type, setType] = useState("Food");
  const lastReview = Object.keys(d.reviews)
    .filter((k) => k.startsWith("week") && k !== review)
    .sort()
    .reverse();
  const records = exercises.flatMap((m) => {
    const best = (until: string) =>
      Math.max(
        0,
        ...Object.entries(d.sessions)
          .filter(([a, x]) => x.done && a <= until)
          .flatMap(([, x]) => x.sets[m]?.map((v) => v[0]) || []),
      );
    return best(last) > best(shift(first, -1))
      ? [
          <div className="row" key={m}>
            {m}
            <strong>
              {best(last)} {d.unit}
            </strong>
          </div>,
        ]
      : [];
  });
  const inputs = (values: (number | null)[] = [], prefix = "") => (
    <div className="fields">
      {metrics.map((m, i) => (
        <label key={m}>
          {m} {i ? "(g)" : "(kcal)"}
          <input
            name={prefix + m}
            type="number"
            min="0"
            step="any"
            defaultValue={values[i] ?? ""}
            placeholder="—"
          />
        </label>
      ))}
    </div>
  );
  const settings = (
    <div className="stack">
      <p>
        {d.name} · {d.unit} · {d.zone}
      </p>
      <button className="outline" onClick={() => open(5)}>
        Edit goals and schedule
      </button>
      <Family profile={profile} />
      {db ? (
        <Button onClick={() => db!.auth.signOut()}>Sign out</Button>
      ) : (
        <>
          <p>
            Local preview. Records stay in this browser and can be seen by
            anyone using it. AI and account sync require connected services.
          </p>
          <Button
            onClick={() => {
              if (confirm("Replace this local journal with a blank profile?")) {
                setOffset(0);
                route(0);
                localStorage.removeItem("op-dob");
                updateProfile({ ...profile, dob: null });
                setSetup(false);
                setMonth(t.slice(0, 7));
                commit(fresh(d.zone));
              }
            }}
          >
            Start fresh
          </Button>
          <button
            onClick={() => {
              if (confirm("Replace this local journal with sample data?")) {
                setOffset(0);
                route(0);
                localStorage.removeItem("op-dob");
                updateProfile({ ...profile, dob: null });
                setSetup(false);
                commit(sample(d.zone));
              }
            }}
          >
            Restore sample data
          </button>
        </>
      )}
    </div>
  );
  return (
    <MotionConfig reducedMotion="user">
      <div className="shell" aria-busy={working || busy}>
        <aside inert={active >= 0} className={menu ? "visible" : ""}>
          <Brand />
          <small className="overline">MY JOURNAL</small>
          <nav>
            {nav.map((n, i) => {
              if (i === 6 && !canChat) return null;
              const Icon = icons[i];
              return (
                <button
                  key={n}
                  aria-current={page === i ? "page" : undefined}
                  className={page === i ? "selected" : ""}
                  onClick={() => route(i)}
                >
                  {page === i && (
                    <motion.span
                      className="nav-current"
                      layoutId="nav-current"
                      transition={{
                        type: "spring",
                        stiffness: 470,
                        damping: 38,
                      }}
                    />
                  )}
                  <Icon />
                  {n}
                </button>
              );
            })}
          </nav>
          <div className="spacer" />
          <GoalLink
            kind={g.kind}
            percent={current ? progress(current) : null}
            onClick={() => route(4)}
          />
          <ThemeToggle label />
          <button className="side" onClick={() => open(8)}>
            <Settings2 />
            Settings
          </button>
          <button className="profile" onClick={() => open(8)}>
            <span className="avatar">{d.name[0] || "O"}</span>
            <span>
              {d.name || "New member"}
              <small>
                {db
                  ? profile.role === "child"
                    ? "Child profile"
                    : profile.role === "teen"
                      ? "Supervised account"
                      : "Personal account"
                  : "Local preview"}
              </small>
            </span>
            <Next />
          </button>
        </aside>
        {menu && <div className="shade" onClick={() => toggle(false)} />}
        <main inert={active >= 0 || menu}>
          <div className="mobile">
            <button
              aria-label="Open menu"
              aria-expanded={menu}
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <Brand />
            {canChat && (
              <button
                className="chat-shortcut"
                aria-label="Open AI Coach"
                onClick={() => route(6)}
              >
                <Sparkles size={18} />
              </button>
            )}
            <ThemeToggle />
            <button
              onClick={() => open(8)}
              className="avatar"
              aria-label="Profile settings"
            >
              {d.name[0]}
            </button>
          </div>
          <header>
            <div>
              <div className="eyebrow">
                {page === 0
                  ? offset
                    ? "Daily overview"
                    : date(s).toLocaleDateString("en-US", { weekday: "long" }) +
                      " overview"
                  : "My journal"}
              </div>
              <h1>
                {page === 0
                  ? offset
                    ? short(s)
                    : "Hello, " + d.name.split(" ")[0]
                  : nav[page]}
              </h1>
            </div>
            <div className="tools">
              {page < 4 && dayPicker}
              {page === 4
                ? action(5, "Edit goal")
                : page < 5 && action(7, "Quick log")}
            </div>
          </header>
          {canChat ? (
            <CoachChat key={profile.id} data={d} active={page === 6} day={t} />
          ) : (
            page === 6 && <p>Coach chat is unavailable for this profile.</p>
          )}
          <motion.div
            className="stack"
            key={page}
            initial={reduce ? false : { opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
          >
            {page === 0 && (
              <>
                <WeekStrip d={d} today={t} selected={s} onSelect={selectDate} />
                {!offset &&
                  !p.habits.length &&
                  !p.split.some((x) => x.moves.length) && (
                    <section className="starter">
                      <div>
                        <strong>Build your routine</strong>
                        <small>
                          Add daily habits and plan your first workout.
                        </small>
                      </div>
                      <button
                        className="outline"
                        onClick={() => {
                          setType("Food");
                          open(2);
                        }}
                      >
                        <Plus size={15} />
                        Daily habit
                      </button>
                      <button className="primary" onClick={() => open(6)}>
                        <Dumbbell size={16} />
                        Plan workouts
                      </button>
                    </section>
                  )}
                <div className="dashboard overview">
                  {weight}
                  {nutrients}
                  {checklist}
                  {workout}
                  <MuscleMap
                    workout={z}
                    resting={resting || (!z && !split.moves.length)}
                  />
                </div>
              </>
            )}
            {page === 1 && (
              <>
                <BodyTrend d={d} day={s} profile={profile} setup={goSetup} />
                <div className="dashboard">
                  {weight}
                  <section className="card stack">
                    <h3>
                      <Target />
                      Goal progress
                    </h3>
                    <h2>{g.kind}</h2>
                    <p>
                      {g.start} {g.target ? "→ " + g.target : ""} {d.unit}
                    </p>
                    {current && progress(current) != null && (
                      <>
                        <progress max={100} value={progress(current)!} />
                        <strong>{progress(current)}% of weight change</strong>
                      </>
                    )}
                    <div className="weight-stats">
                      <div>
                        <small>7-day average</small>
                        <strong>
                          {avg === null ? "—" : avg + " " + d.unit}
                        </strong>
                      </div>
                      <div>
                        <small>Next weigh-in</small>
                        <strong>
                          {upcoming === t
                            ? "Today"
                            : upcoming
                              ? short(upcoming)
                              : "—"}
                        </strong>
                      </div>
                    </div>
                    <p>{p.cadence} weigh-ins</p>
                    <button className="outline" onClick={() => open(5)}>
                      Edit goal
                    </button>
                  </section>
                </div>
                <section className="card">
                  <h3>
                    <History />
                    Weight history
                  </h3>
                  {!w.length && (
                    <p>
                      No weight entries yet. Use Log weight to start tracking.
                    </p>
                  )}
                  {w
                    .slice()
                    .reverse()
                    .map(([a, b]) => (
                      <button
                        key={a}
                        className="line"
                        onClick={() => {
                          setOffset(
                            Math.round((+date(a) - +date(t)) / 86400000),
                          );
                          open(0);
                        }}
                      >
                        {short(a)}, {a.slice(0, 4)}
                        <b>
                          {b} {d.unit}
                        </b>
                      </button>
                    ))}
                </section>
              </>
            )}
            {page === 2 && (
              <>
                {profile.stage >= 2 && (
                  <FinishDay d={d} day={s} save={save} busy={busy} />
                )}
                <div className="dashboard">
                  {nutrients}
                  {checklist}
                </div>
                <section className="card">
                  <div className="row">
                    <h3>Food log</h3>
                    {action(1, "Add meal")}
                  </div>
                  {!ms.length && <p>No meals logged for this day.</p>}
                  {ms.map((m) => (
                    <div className="line" key={m.id}>
                      <button
                        className="grow text-left"
                        onClick={() => editFood(m)}
                      >
                        {m.name} × {m.qty}
                        <small>
                          {m.mac[0] != null
                            ? sum(m.qty * m.mac[0]) + " kcal"
                            : "Calories unknown"}{" "}
                          ·{" "}
                          {m.micro
                            ? m.micro + " per serving"
                            : "Micronutrients unknown"}
                        </small>
                      </button>
                      {m.photo && (
                        <button
                          aria-label="View photo"
                          onClick={() =>
                            run(async () => {
                              if (db) {
                                const { data } = await db.storage
                                  .from("meals")
                                  .download(
                                    m.photo!,
                                    { cacheNonce: crypto.randomUUID() },
                                    { cache: "no-store" },
                                  );
                                if (!data) throw Error("Photo unavailable");
                                P(URL.createObjectURL(data));
                              } else P(m.photo!);
                              open(9);
                            })
                          }
                        >
                          <Camera />
                        </button>
                      )}
                      <button
                        aria-label="Delete meal"
                        onClick={() => removeFood(m)}
                      >
                        <Trash2 />
                      </button>
                    </div>
                  ))}
                  <p>
                    Totals include known values only. Tap an entry to edit its
                    portions.
                  </p>
                </section>
                {!offset && (
                  <section className="card">
                    <div className="row">
                      <h3>Daily routine</h3>
                      <Button
                        onClick={() => {
                          setType("Food");
                          open(2);
                        }}
                      >
                        Add item
                      </Button>
                    </div>
                    {p.habits.map((h) => (
                      <div key={h.id} className="line">
                        <button
                          onClick={() => {
                            open(2);
                            E(h);
                            setType(h.type);
                          }}
                        >
                          {h.name} · {h.type}
                        </button>
                        <button
                          aria-label="Remove habit"
                          onClick={() =>
                            commit({
                              plans: plans({
                                habits: p.habits.filter((x) => x.id !== h.id),
                              }),
                            })
                          }
                        >
                          <Trash2 />
                        </button>
                      </div>
                    ))}
                  </section>
                )}
              </>
            )}
            {page === 3 && (
              <Training
                key={s}
                {...{ d, s, split, z, setSession, toggleRest, resting }}
                plan={() => {
                  setOffset(0);
                  open(6);
                }}
              />
            )}
            {page === 4 && (
              <>
                <NutritionCoach
                  {...{ d, profile, save, updateProfile, busy }}
                  initial={setup}
                />
                <section className="card stack">
                  <h3>
                    <Target />
                    {g.kind}
                  </h3>
                  <h2>
                    {current} {g.target ? "→ " + g.target : ""} {d.unit}
                  </h2>
                  <p>{g.focus}</p>
                  <p>
                    {metrics
                      .map(
                        (k, i) =>
                          k + " " + (g.targets[i] || "—") + (i ? "g" : " kcal"),
                      )
                      .join(" · ")}
                  </p>
                  {g.reason && <p>{g.reason}</p>}
                </section>
                {d.coachHistory && (
                  <section className="card stack">
                    <h3>Target history</h3>
                    {Object.values(d.coachHistory)
                      .reverse()
                      .map((e) => (
                        <details key={e.time}>
                          <summary>
                            {new Date(e.time).toLocaleDateString()} · {e.action}
                          </summary>
                          <p>
                            {metrics
                              .map(
                                (k, i) =>
                                  k + " " + e.targets[i] + (i ? "g" : " kcal"),
                              )
                              .join(" · ")}
                          </p>
                        </details>
                      ))}
                  </section>
                )}
                {profile.dob &&
                  profile.role === "self" &&
                  profile.stage > 0 &&
                  lastReview.length > 0 && (
                    <section className="card stack">
                      <h3>Past check-ins</h3>
                      {lastReview.map((k) => (
                        <details key={k}>
                          <summary>
                            Week ending {short(shift(k.slice(4), -1))} ·{" "}
                            {d.reviews[k].status || "Archived"}
                          </summary>
                          <p>{d.reviews[k].text}</p>
                        </details>
                      ))}
                    </section>
                  )}
              </>
            )}
            {page === 5 && (
              <>
                <label>
                  Review month
                  <input
                    type="month"
                    min={start.slice(0, 7)}
                    max={t.slice(0, 7)}
                    value={month}
                    onChange={(e) => {
                      if (
                        e.target.value >= start.slice(0, 7) &&
                        e.target.value <= t.slice(0, 7)
                      )
                        setMonth(e.target.value);
                    }}
                  />
                </label>
                <div className="dashboard">
                  <section className="card stack">
                    <h3>Consistency</h3>
                    <h1>
                      {report.percent == null
                        ? "No tasks due"
                        : report.percent + "%"}
                    </h1>
                    {Object.entries(report.counts).map(([k, [a, b]]) => (
                      <div key={k}>
                        <div className="row">
                          {k}
                          <strong>
                            {a} / {b}
                          </strong>
                        </div>
                        <progress value={a} max={b} />
                      </div>
                    ))}
                    <p>
                      Each category counts equally. Rest days are excluded from
                      training.
                    </p>
                  </section>
                  <section className="card stack">
                    <h3>Daily completion</h3>
                    <div className="calendar">
                      {days.map((x) => (
                        <small key={x}>{x}</small>
                      ))}
                      {Array.from({ length: date(last).getDate() }, (_, i) => {
                        const a = report.calendar.find(
                          (x) => date(x.s).getDate() === i + 1,
                        );
                        return (
                          <span
                            key={i}
                            title={a ? a.done + " of " + a.n : "No tasks"}
                            style={{
                              gridColumn: i
                                ? undefined
                                : date(first).getDay() + 1,
                              background: a?.n
                                ? "rgba(47,103,228," +
                                  (0.1 + (0.4 * a.done) / a.n) +
                                  ")"
                                : "var(--track)",
                            }}
                          >
                            {i + 1}
                          </span>
                        );
                      })}
                    </div>
                    <p>Stronger blues mean more tasks completed.</p>
                  </section>
                </div>
                <section className="card stack">
                  <h3>Weight toward goal</h3>
                  {monthW.length && mg && endW ? (
                    <>
                      <p>
                        {monthW[0][1]} → {endW} {d.unit}{" "}
                        {mg.target
                          ? " · " +
                            sum(Math.abs(mg.target - endW)) +
                            " " +
                            d.unit +
                            " from goal"
                          : ""}
                      </p>
                      <Plot rows={monthW} unit={d.unit} />
                    </>
                  ) : (
                    <p>No weigh-ins this month.</p>
                  )}
                  <h3>New personal records</h3>
                  {records.length ? (
                    records
                  ) : (
                    <p>No new lifting records this month.</p>
                  )}
                </section>
              </>
            )}
          </motion.div>
        </main>
        <footer inert={active >= 0 || menu}>
          {[0, 2, -1, 3, 5].map((n, i) => {
            const Icon = n < 0 ? Plus : icons[n];
            return (
              <button
                key={i}
                aria-current={page === n ? "page" : undefined}
                aria-label={n < 0 ? "Quick log" : undefined}
                className={n < 0 ? "add" : page === n ? "on" : ""}
                onClick={() => (n < 0 ? open(7) : route(n))}
              >
                <Icon />
                {["Home", "Food", "", "Train", "Review"][i]}
              </button>
            );
          })}
        </footer>
        {active >= 0 && (
          <div
            className="overlay"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !working) open(-1);
            }}
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-label={labels[active]}
              initial={reduce ? false : { scale: 0.98, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              transition={{ type: "spring", stiffness: 430, damping: 36 }}
              className="card modal stack"
              key={active}
            >
              <div className="row">
                <h2>{active === 4 ? "Set up your profile" : labels[active]}</h2>
                {d.name && (
                  <button
                    aria-label="Close"
                    disabled={working}
                    onClick={() => open(-1)}
                  >
                    <X />
                  </button>
                )}
              </div>
              {active === 7 &&
                [0, 1, 3, 2].map((n, i) => {
                  const Icon = [Scale, Utensils, Dumbbell, Leaf][i];
                  return (
                    <button
                      className="line quick-item"
                      key={n}
                      onClick={() => {
                        if (n === 3) {
                          route(3);
                          open(-1);
                        } else {
                          if (n === 2) {
                            setOffset(0);
                            setType("Food");
                          }
                          open(n);
                        }
                      }}
                    >
                      <Icon />
                      <span>
                        {labels[n]}
                        <small>
                          {
                            [
                              "Record a weigh-in",
                              "Log food or scan a photo",
                              "Track sets and reps",
                              "Add a recurring habit",
                            ][i]
                          }
                        </small>
                      </span>
                      <Next />
                    </button>
                  );
                })}
              {active === 6 && (
                <Planner
                  split={p.split}
                  onSave={(split) => commit({ plans: plans({ split }) })}
                />
              )}
              {active === 8 && settings}
              {active === 4 && db && !profile.dependent && <Join />}
              {active === 4 && profile.role === "child" && (
                <button
                  className="outline"
                  onClick={() => {
                    sessionStorage.removeItem("op-dependent");
                    location.reload();
                  }}
                >
                  Return to my journal
                </button>
              )}
              {active === 9 && <img alt="Saved meal" src={photo} />}
              {[0, 1, 2, 4, 5].includes(active) && (
                <form className="stack" onSubmit={submit}>
                  {active === 0 && (
                    <label>
                      {short(s)} · Weight ({d.unit})
                      <input
                        autoFocus
                        name="weight"
                        type="number"
                        step="any"
                        min=".1"
                        required
                        defaultValue={d.weights[s] ?? current}
                      />
                    </label>
                  )}
                  {active === 4 && (
                    <>
                      <label>
                        First name
                        <input
                          required
                          pattern=".*\S.*"
                          name="name"
                          maxLength={28}
                        />
                      </label>
                      <div className="fields">
                        <label>
                          Units
                          <select name="unit">
                            <option>kg</option>
                            <option>lb</option>
                          </select>
                        </label>
                        <label>
                          Current weight
                          <input
                            type="number"
                            step="any"
                            min=".1"
                            required
                            name="weight"
                          />
                        </label>
                      </div>
                      <label>
                        Time zone
                        <select name="zone" defaultValue={d.zone}>
                          {Array.from(
                            new Set([
                              d.zone,
                              ...Intl.supportedValuesOf("timeZone"),
                            ]),
                          ).map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                        </select>
                      </label>
                    </>
                  )}
                  {(active === 4 || active === 5) && (
                    <>
                      <label>
                        Fitness goal
                        <select name="kind" defaultValue={g.kind}>
                          {opts.map((o) => (
                            <option key={o}>{o}</option>
                          ))}
                        </select>
                      </label>
                      <div className="fields">
                        <label>
                          Target weight (optional)
                          <input
                            type="number"
                            step="any"
                            min=".1"
                            name="target"
                            defaultValue={g.target || ""}
                          />
                        </label>
                        <label>
                          Weigh in
                          <select
                            name="cadence"
                            defaultValue={latest(d.plans, t).cadence}
                          >
                            <option>Daily</option>
                            <option>Weekly</option>
                            <option>Monthly</option>
                          </select>
                        </label>
                      </div>
                      <label>
                        Experience and diet preferences
                        <textarea name="focus" defaultValue={g.focus} />
                      </label>
                      {active === 4 && (
                        <label className="inline">
                          <input type="checkbox" name="setupCoach" />
                          Set up nutrition & BMI after saving
                        </label>
                      )}
                      <strong>Daily targets · optional</strong>
                      {inputs(g.targets.map((x) => x || null))}
                    </>
                  )}
                  {active === 1 && (
                    <>
                      {!food && (
                        <p>
                          {profile.role === "child" ||
                          (profile.role === "teen" && !profile.scan)
                            ? "Manual logging is available. Meal scanning is off."
                            : db && !profile.dob
                              ? "Set up your birth date in Goals to check scan eligibility. Manual logging is always available."
                              : "Scan a photo or describe your meal using an external AI service. Review estimates before saving."}
                        </p>
                      )}
                      {food?.photo && (
                        <label className="inline">
                          <input name="removePhoto" type="checkbox" />
                          Remove existing photo from this entry
                        </label>
                      )}
                      {!draft.length && (
                        <>
                          <input
                            type="file"
                            accept="image/*"
                            aria-label="Meal photo"
                            disabled={working}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              I("");
                              if (file) run(async () => I(await jpeg(file)));
                            }}
                          />
                        </>
                      )}{" "}
                      {img && (
                        <>
                          <img
                            className="max-h-36 object-contain"
                            alt="Preview"
                            src={img}
                          />
                          <label className="inline">
                            <input type="checkbox" name="keep" />
                            Save photo privately with this meal
                          </label>
                        </>
                      )}
                      {!food &&
                        !draft.length &&
                        profile.role !== "child" &&
                        (profile.role !== "teen" || profile.scan) &&
                        (!db || profile.dob) && (
                          <>
                            <label>
                              Description
                              <textarea
                                name="desc"
                                placeholder="Ingredients and serving sizes"
                              />
                            </label>
                            <button
                              className="outline"
                              type="button"
                              disabled={working}
                              onClick={(e) => {
                                const desc = String(
                                  new FormData(e.currentTarget.form!).get(
                                    "desc",
                                  ) || "",
                                ).trim();
                                run(async () => {
                                  if (!img && !desc)
                                    throw Error(
                                      "Add a photo or description first.",
                                    );
                                  const teen = profile.role === "teen";
                                  if (teen && !profile.scan)
                                    throw Error(
                                      "Your guardian hasn’t enabled meal scanning.",
                                    );
                                  if (
                                    teen &&
                                    !confirm(
                                      "Send this meal description and any selected photo to an external AI service for this scan?",
                                    )
                                  )
                                    return;
                                  if (
                                    profile.role === "child" ||
                                    (db && !profile.dob)
                                  )
                                    throw Error(
                                      "Set up an eligible profile in Goals first.",
                                    );
                                  setDraft(
                                    scanFoods(
                                      await ask("meal", desc, img, teen),
                                      ms,
                                    ),
                                  );
                                });
                              }}
                            >
                              Estimate with AI
                            </button>
                          </>
                        )}
                      {!!draft.length && (
                        <>
                          <div className="row">
                            <h3>Review foods</h3>
                            <button
                              type="button"
                              className="coach-link"
                              onClick={() => setDraft([])}
                            >
                              Start over
                            </button>
                          </div>
                          <small aria-live="polite">
                            {draft.filter((x) => x.include).length} of{" "}
                            {draft.length} to add · Existing entries stay
                            unchanged.
                          </small>
                          {draft.map((x, i) => (
                            <div className="scan-item stack" key={x.id}>
                              <label className="inline">
                                <input
                                  type="checkbox"
                                  checked={x.include}
                                  onChange={(e) =>
                                    setDraft(
                                      draft.map((y) =>
                                        x === y
                                          ? { ...y, include: e.target.checked }
                                          : y,
                                      ),
                                    )
                                  }
                                />
                                {x.match ? "Add another serving of " : "Add "}
                                {x.name}
                              </label>
                              {x.match && (
                                <small>
                                  Scanned × {x.qty} · Already logged ·{" "}
                                  {x.match.name} × {x.match.qty}
                                </small>
                              )}
                              <fieldset
                                className="stack min-w-0"
                                hidden={!x.include}
                                disabled={!x.include}
                              >
                                <div className="fields">
                                  <label>
                                    Food
                                    <input
                                      required
                                      name={i + "-name"}
                                      defaultValue={x.name}
                                    />
                                  </label>
                                  <label>
                                    Servings
                                    <input
                                      required
                                      type="number"
                                      step="any"
                                      min=".01"
                                      name={i + "-qty"}
                                      defaultValue={x.qty}
                                    />
                                  </label>
                                </div>
                                <label>
                                  One serving
                                  <input
                                    name={i + "-items"}
                                    defaultValue={x.items}
                                  />
                                </label>
                                <details>
                                  <summary>
                                    Nutrition per serving ·{" "}
                                    {x.mac[0] ?? "Unknown"} kcal estimate
                                  </summary>
                                  <small>Blank values are unknown.</small>
                                  {inputs(x.mac, i + "-")}
                                  <label>
                                    Micronutrients
                                    <input
                                      name={i + "-micro"}
                                      defaultValue={x.micro}
                                      placeholder="Unknown"
                                    />
                                  </label>
                                </details>
                              </fieldset>
                            </div>
                          ))}
                        </>
                      )}
                    </>
                  )}
                  {active === 2 && (
                    <label>
                      Routine type
                      <select
                        name="type"
                        value={type}
                        onChange={(e) => setType(e.target.value)}
                      >
                        {["Food", "Supplement", "Rule"].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  )}
                  {((active === 1 && !draft.length) || active === 2) && (
                    <div className="stack" key={JSON.stringify(meal)}>
                      <label>
                        Name
                        <input name="name" required defaultValue={meal?.name} />
                      </label>
                      {(active === 1 || type === "Food") && (
                        <>
                          <label>
                            Ingredients and portions
                            <textarea name="items" defaultValue={meal?.items} />
                          </label>
                          <label>
                            Servings
                            <input
                              required
                              type="number"
                              name="qty"
                              step="any"
                              min=".01"
                              defaultValue={meal?.qty ?? 1}
                            />
                          </label>
                          <strong>Nutrition per serving</strong>
                          <small>
                            Leave unknown values blank. Adjust servings to scale
                            totals.
                          </small>
                          {inputs(meal?.mac)}
                          <label>
                            Micronutrients
                            <input name="micro" defaultValue={meal?.micro} />
                          </label>
                        </>
                      )}
                    </div>
                  )}
                  <Button disabled={working || busy}>
                    {working
                      ? "Working…"
                      : draft.length && !draft.some((x) => x.include)
                        ? "Close without adding"
                        : "Save"}
                  </Button>
                  {active === 0 && d.weights[s] && (
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm("Remove this weigh-in?")) {
                          const weights = { ...d.weights };
                          delete weights[s];
                          commit({ weights });
                        }
                      }}
                    >
                      Remove weigh-in
                    </button>
                  )}
                </form>
              )}
            </motion.section>
          </div>
        )}
        {notice && active < 0 && (
          <motion.div
            role="status"
            className="saved-notice"
            initial={reduce ? false : { y: 12, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
          >
            <CircleCheck size={18} />
            {notice}
          </motion.div>
        )}
        {cleanupError && !err && (
          <button className="warning" onClick={() => setCleanupError(false)}>
            Photo cleanup failed. A private copy may remain in storage. ×
          </button>
        )}
        {err && (
          <button className="warning" onClick={() => say("")}>
            {err} ×
          </button>
        )}
      </div>
    </MotionConfig>
  );
}
