import { lifts } from "./lifts.ts";
export const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const metrics = ["Calories", "Protein", "Carbs", "Fat", "Fiber"];
export const library: Record<string, string[]> = {
  Chest: [
    "Barbell bench press",
    "Incline dumbbell press",
    "Cable fly",
    "Push-up",
    "Chest press",
    "Dumbbell fly",
    "Dips",
  ],
  Back: [
    "Lat pulldown",
    "Pull-up",
    "Barbell row",
    "Seated cable row",
    "Deadlift",
    "Single-arm row",
    "Face pull",
  ],
  Legs: [
    "Back squat",
    "Leg press",
    "Romanian deadlift",
    "Walking lunge",
    "Leg curl",
    "Leg extension",
    "Calf raise",
    "Bulgarian split squat",
    "Hip thrust",
    "Goblet squat",
  ],
  Shoulders: [
    "Overhead press",
    "Lateral raise",
    "Rear delt fly",
    "Arnold press",
    "Front raise",
  ],
  Arms: [
    "Biceps curl",
    "Hammer curl",
    "Triceps pushdown",
    "Skull crusher",
    "Preacher curl",
    "Overhead extension",
  ],
  Core: [
    "Cable crunch",
    "Hanging leg raise",
    "Sit-up",
    "Russian twist",
    "Ab wheel rollout",
  ],
};
// Keep the original order for the seeded demo routines.
const legacyExercises = Object.values(library).flat();
for (const [name, info] of Object.entries(lifts)) {
  if (!library[info.group].includes(name)) library[info.group].push(name);
}
export const exercises = [
  ...legacyExercises,
  ...Object.keys(lifts).filter((name) => !legacyExercises.includes(name)),
];
export type LiftTarget = {
  weight: number;
  reps: number;
  sets: number;
  step?: number;
};
export function nextLift(
  sessions: Data["sessions"],
  day: string,
  name: string,
) {
  const recent = Object.entries(sessions)
    .filter(([d, s]) => d < day && s.done && s.moves.includes(name))
    .sort(([a], [b]) => b.localeCompare(a));
  const target = recent.find(([, s]) => s.targets?.[name])?.[1].targets?.[name];
  const sets =
    recent.find(([, s]) => s.sets[name]?.length)?.[1].sets[name] || [];
  const weight = Math.max(0, ...sets.map(([w]) => w));
  const working = sets.filter(([w]) => w === weight);
  const base = target || {
    weight,
    sets: working.length || 3,
    reps: Math.max(1, ...working.map(([, r]) => r)),
  };
  const success =
    recent.length >= 2 &&
    recent.slice(0, 2).every(([, s]) => {
      const goal = s.targets?.[name];
      return (
        goal &&
        goal.weight === base.weight &&
        goal.reps === base.reps &&
        goal.sets === base.sets &&
        (s.sets[name] || []).filter(
          ([w, r]) => w === base.weight && r >= base.reps,
        ).length >= base.sets
      );
    });
  return {
    base: { ...base, reps: !target && !working.length ? 8 : base.reps },
    increase: success,
  };
}
export const date = (s: string) => new Date(s + "T12:00:00");
export function today(zone: string) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: zone }).format(
    new Date(),
  );
}
export function shift(s: string, n: number) {
  let d = date(s);
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export const short = (s: string) =>
  date(s).toLocaleDateString("en-US", { month: "short", day: "numeric" });
export const id = () => crypto.randomUUID();
export type Food = {
  id: string;
  name: string;
  qty: number;
  mac: (number | null)[];
  micro?: string;
  photo?: string;
  items?: string;
};
export type Habit = Food & { type: "Food" | "Rule" | "Supplement" };
export type Split = { name: string; moves: string[] };
export type Session = Split & {
  targets?: Record<string, LiftTarget>;
  sets: Record<string, number[][]>;
  notes: Record<string, string>;
  done: boolean;
  until: number;
};
export type Plan = {
  since: string;
  habits: Habit[];
  split: Split[];
  cadence: string;
};
export type Goal = {
  since: string;
  kind: string;
  start: number;
  target: number;
  targets: number[];
  focus: string;
  reason?: string;
};
export type Review = { text: string; targets?: number[]; status?: string };
export type Data = {
  restDays?: Record<string, boolean>;
  nutrition?: import("./coach").Setup;
  finished?: Record<string, { time: string; revision: number }>;
  coachHistory?: Record<
    string,
    { time: string; action: string; version: string; targets: number[] }
  >;
  mealRevision?: Record<string, number>;
  name: string;
  zone: string;
  unit: string;
  weights: Record<string, number>;
  plans: Plan[];
  goals: Goal[];
  meals: Record<string, Food[]>;
  checks: Record<string, string[]>;
  sessions: Record<string, Session>;
  reviews: Record<string, Review>;
};
export function latest<T extends { since: string }>(list: T[], s: string) {
  return list.filter((v) => v.since <= s).at(-1)!;
}
export function fresh(zone: string): Data {
  const since = today(zone);
  return {
    name: "",
    zone,
    unit: "kg",
    weights: {},
    plans: [
      {
        since,
        habits: [],
        split: days.map(() => ({ name: "", moves: [] })),
        cadence: "Weekly",
      },
    ],
    goals: [
      {
        since,
        kind: "Build muscle",
        start: 0,
        target: 0,
        targets: [0, 0, 0, 0, 0],
        focus: "",
      },
    ],
    meals: {},
    checks: {},
    sessions: {},
    reviews: {},
  };
}
export function due(d: Data, s: string) {
  const p = latest(d.plans, s),
    a = date(s),
    start = date(d.plans[0].since);
  const weight =
    p.cadence === "Daily" ||
    (p.cadence === "Weekly"
      ? a.getDay() === start.getDay()
      : a.getDate() ===
        Math.min(
          start.getDate(),
          new Date(a.getFullYear(), a.getMonth() + 1, 0).getDate(),
        ));
  const split = p.split[a.getDay()];
  return [
    ...(weight
      ? [
          {
            name: "Log weight",
            cat: "Weight",
            id: "weight",
            done: !!d.weights[s],
          },
        ]
      : []),
    ...p.habits.map((h) => ({
      name: h.name,
      id: h.id,
      cat: h.type === "Supplement" ? "Supplements" : "Diet",
      done:
        h.type === "Food"
          ? !!d.meals[s]?.some((m) => m.id === h.id)
          : !!d.checks[s]?.includes(h.id),
    })),
    ...(split.moves.length && !d.restDays?.[s]
      ? [
          {
            name: split.name,
            cat: "Training",
            id: "workout",
            done: !!d.sessions[s]?.done,
          },
        ]
      : []),
  ];
}
export const total = (ms: Food[]) =>
  metrics.map((_, i) =>
    ms.reduce((sum, m) => sum + (m.mac[i] ?? 0) * m.qty, 0),
  );
export const saveFood = (ms: Food[], food: Food) => [
  ...ms.filter((m) => m.id !== food.id),
  food,
];
export function score(d: Data, start: string, end: string) {
  const counts: Record<string, number[]> = {};
  const calendar = [];
  for (let s = start; s <= end; s = shift(s, 1)) {
    if (s < d.plans[0].since) continue;
    const tasks = due(d, s);
    for (const t of tasks) {
      const c = (counts[t.cat] ??= [0, 0]);
      c[1]++;
      if (t.done) c[0]++;
    }
    calendar.push({
      s,
      done: tasks.filter((t) => t.done).length,
      n: tasks.length,
    });
  }
  const a = Object.values(counts);
  return {
    counts,
    calendar,
    percent: a.length
      ? Math.round((100 * a.reduce((v, [x, y]) => v + x / y, 0)) / a.length)
      : null,
  };
}
export const volume = (s: Session) =>
  Object.values(s.sets)
    .flat()
    .reduce((v, [w, r]) => v + w * r, 0);
export function session(p: Split): Session {
  return { ...p, notes: {}, sets: {}, until: 0, done: false };
}
export function sample(zone: string): Data {
  const d = fresh(zone),
    t = today(zone),
    p = d.plans[0],
    since = shift(t, -83);
  d.name = "Alex";
  p.since = since;
  p.cadence = "Daily";
  d.goals = [
    {
      since,
      kind: "Lean down",
      start: 81,
      target: 72,
      targets: [2400, 160, 280, 70, 30],
      focus: "Keep a consistent training routine and track protein.",
    },
  ];
  p.habits = [
    {
      name: "Breakfast · oats & berries",
      id: "oats",
      qty: 1,
      mac: [440, 26, 60, 11, 8],
      type: "Food",
    },
    { name: "Take creatine", id: "cr", qty: 1, mac: [], type: "Supplement" },
    { name: "No added sugar", id: "sugar", qty: 1, mac: [], type: "Rule" },
  ];
  for (let i = 0; i < 84; i++) {
    const s = shift(since, i),
      ix = i % 7;
    const a = [
      ["Push day", 0, 1, 2, 24, 25, 31],
      ["Pull day", 7, 8, 9, 10, 29],
      ["Leg day", 14, 15, 16, 18, 20],
      [],
      ["Upper body", 0, 7, 9, 24, 29],
      ["Lower body", 14, 16, 18, 19, 20],
      [],
    ] as [string, ...number[]][];
    const [name, ...moves] = a[(ix + 1) % 7] ?? [];
    const split = { name: name || "", moves: moves.map((j) => exercises[j]) };
    p.split[date(s).getDay()] = split;
    d.weights[s] = +(
      81 -
      i * 0.051 +
      Math.sin(i * 1.43) * 0.34 +
      Math.cos(i * 0.56) * 0.32
    ).toFixed(1);
    if (i % 6) d.checks[s] = i === 83 ? ["cr"] : ["cr", "sugar"];
    if (i % 8)
      d.meals[s] = [
        p.habits[0],
        {
          name: "Chicken rice bowl",
          id: "rice",
          qty: 1,
          mac: [780, 56, 88, 23, 6],
        },
        {
          name: "Greek yogurt & fruit",
          id: "yogurt",
          qty: 1,
          mac: [320, 30, 38, 6, 4],
        },
      ];
    if (name && i < 83 && i % 11) {
      let z = session(split);
      z.done = true;
      for (const m of z.moves)
        z.sets[m] = [
          [20 + Math.floor(i / 7), 10],
          [25 + Math.floor(i / 7), 8],
        ];
      d.sessions[s] = z;
    }
  }
  d.weights[t] = 76.4;
  return d;
}

export function foodKey(name: string) {
  return name
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(
      /\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|large|small|medium|hard|soft|boiled|scrambled|fried|poached|slices?|of|whole|pieces?)\b/g,
      " ",
    )
    .replace(
      /\b(eggs|bananas|apples|almonds|oranges|pancakes|potatoes|berries|toasts)\b/g,
      (w) =>
        w === "potatoes"
          ? "potato"
          : w === "berries"
            ? "berry"
            : w.slice(0, -1),
    )
    .trim()
    .replace(/ +/g, " ");
}
export function scanFoods(raw: unknown, logged: Food[]) {
  const foods = (raw as { foods?: unknown })?.foods;
  const invalid =
    "Couldn’t identify the foods. Try another photo or enter the meal manually.";
  if (!Array.isArray(foods) || !foods.length || foods.length > 25)
    throw Error(invalid);
  return foods.map((v) => {
    if (typeof v?.name !== "string" || !v.name.trim() || !Array.isArray(v.mac))
      throw Error(invalid);
    const key = foodKey(v.name);
    const match = key ? logged.find((m) => foodKey(m.name) === key) : undefined;
    return {
      name: v.name.trim(),
      id: id(),
      qty:
        typeof v.qty === "number" && Number.isFinite(v.qty) && v.qty >= 0.01
          ? v.qty
          : 1,
      items: typeof v.items === "string" ? v.items : "",
      micro: typeof v.micro === "string" ? v.micro : "",
      mac: metrics.map((_, i): number | null =>
        Number.isFinite(v.mac[i]) && v.mac[i] >= 0 ? v.mac[i] : null,
      ),
      match,
      include: !match,
    };
  });
}
export function unusedPhotos(previous: Food[], next: Data["meals"]) {
  const kept = new Set(
    Object.values(next)
      .flat()
      .map((m) => m.photo),
  );
  return [
    ...new Set(
      previous
        .map((m) => m.photo)
        .filter((p): p is string => !!p && !kept.has(p)),
    ),
  ];
}
