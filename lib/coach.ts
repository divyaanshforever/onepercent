// Health Canada DRI energy equations, 2023. [constant, age, cm, kg].
// The 18-year-old rows include the 20 kcal growth term.
import reference from "./cdc.json" with { type: "json" };
import type { Data } from "./model";
export type Setup = {
  sex: "F" | "M";
  activity: number;
  days?: number;
  minutes?: number;
  pace: "gradual" | "moderate";
  eligible: boolean;
  heights: Record<string, number>;
};
export type Profile = {
  id: string;
  dob: string | null;
  stage: number;
  role: string;
  scan: boolean;
  family?: boolean;
  dependent?: boolean;
  fields?: string[];
  zone?: string;
};
export const activities = ["Inactive", "Low active", "Active", "Very active"];
export const version = "DRI-2023.v1";
const equations = {
  M: [
    [753.07, -10.83, 6.5, 14.1],
    [581.47, -10.83, 8.3, 14.94],
    [1004.82, -10.83, 6.52, 15.91],
    [-517.88, -10.83, 15.61, 19.11],
  ],
  F: [
    [584.9, -7.01, 5.72, 11.71],
    [575.77, -7.01, 6.6, 12.14],
    [710.25, -7.01, 6.54, 12.34],
    [511.83, -7.01, 9.07, 12.56],
  ],
  M18: [
    [-427.51, 3.68, 13.01, 13.15],
    [39.12, 3.68, 8.62, 20.28],
    [-368.19, 3.68, 12.66, 20.46],
    [-651.75, 3.68, 15.38, 23.25],
  ],
  F18: [
    [75.59, -22.25, 8.43, 17.07],
    [-277.54, -22.25, 12.77, 14.73],
    [-169.55, -22.25, 11.74, 18.34],
    [-689.59, -22.25, 18.22, 14.25],
  ],
};
export const kg = (w: number, unit: string) =>
  unit === "lb" ? w * 0.45359237 : w;
export function months(birth: string, day: string) {
  const [y, m, d] = birth.split("-").map(Number),
    [yy, mm, dd] = day.split("-").map(Number);
  return (yy - y) * 12 + mm - m - Number(dd < d);
}
export function height(p: Setup, day: string) {
  return p.heights[
    Object.keys(p.heights)
      .filter((k) => k <= day)
      .sort()
      .at(-1) ?? ""
  ];
}
function normal(z: number) {
  const x = Math.abs(z),
    t = 1 / (1 + 0.2316419 * x);
  const tail =
    0.3989422804014327 *
    Math.exp((-x * x) / 2) *
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z < 0 ? tail : 1 - tail;
}
// CDC 2022 extended BMI-for-age LMS + half-normal upper distribution.
export function bmi(
  weight: number,
  cm: number,
  ageMonths: number,
  sex: Setup["sex"],
) {
  if (!(ageMonths >= 24 && weight > 0 && cm > 0)) return;
  const value = (weight * 10000) / (cm * cm);
  if (ageMonths >= 240)
    return {
      value,
      label:
        value < 18.5
          ? "Underweight"
          : value < 25
            ? "Healthy weight"
            : value < 30
              ? "Overweight"
              : "Obesity",
      percentile: null,
    };
  const row = reference.find(
    (a) =>
      a[0] === (sex === "M" ? 1 : 2) && a[1] === Math.floor(ageMonths) + 0.5,
  );
  if (!row) return;
  const [, , l, m, s, sigma, p95] = row;
  const percentile =
    value >= p95
      ? 90 + 10 * normal((value - p95) / sigma)
      : 100 * normal(((value / m) ** l - 1) / (l * s));
  return {
    value,
    percentile,
    label:
      (percentile > 99.9
        ? ">99.9"
        : percentile < 0.1
          ? "<0.1"
          : percentile.toFixed(1)) + " percentile for age",
  };
}
export function maintenance(age: number, p: Setup, w: number, h: number) {
  if (
    p?.eligible !== true ||
    (p.sex !== "M" && p.sex !== "F") ||
    !Number.isInteger(p.activity) ||
    !Number.isFinite(w) ||
    !Number.isFinite(h) ||
    !Number.isInteger(age) ||
    age < 18 ||
    age > 100 ||
    !(w > 0 && h > 0)
  )
    return;
  const row =
    equations[age === 18 ? (p.sex === "M" ? "M18" : "F18") : p.sex]?.[
      p.activity
    ];
  if (!row) return;
  const [a, b, c, d] = row;
  return Math.round(a + b * age + c * h + d * w);
}
export function estimate(
  age: number,
  p: Setup,
  w: number,
  h: number,
  kind: string,
  trend?: number,
) {
  const base = maintenance(age, p, w, h);
  if (
    (trend !== undefined && !Number.isFinite(trend)) ||
    age < 20 ||
    !base ||
    !["Build muscle", "Lean down", "Gain weight", "Maintain weight"].includes(
      kind,
    ) ||
    !["gradual", "moderate"].includes(p.pace) ||
    !Number.isFinite(base) ||
    base < 1500 ||
    base > 4500 ||
    h < 120 ||
    h > 230
  )
    return;
  const index = (w * 10000) / (h * h),
    loss = kind === "Lean down",
    gain = ["Build muscle", "Gain weight"].includes(kind);
  if (index < 18.5 || index >= 40 || (loss && index < 25)) return;
  // Pilot policy. Do not activate outside reviewed cohorts.
  const direction = loss ? -1 : gain ? 1 : 0;
  const pace = p.pace === "moderate" ? 0.1 : 0.05;
  const fraction = age < 20 ? 0 : direction * pace;
  const correction =
    trend === undefined || !direction || age < 20
      ? 0
      : Math.abs(trend) > 0.01
        ? NaN
        : Math.abs(trend) < 0.001
          ? direction * 50
          : trend * direction > 0.005
            ? -direction * 50
            : 0;
  const calories = Math.round(
    base + Math.max(-300, Math.min(300, base * fraction + correction)),
  );
  if (!Number.isFinite(calories) || calories < 1500 || calories > 4500) return;
  // Round the requested grams first, then clamp inward to whole grams.
  const protein = Math.max(
    Math.ceil((calories * 3) / 100),
    Math.min(
      Math.floor((calories * 6) / 100),
      Math.round(w * (kind === "Build muscle" ? 1.6 : 1.2)),
    ),
  );
  if (protein < w * (age === 18 ? 0.85 : 0.8)) return;
  const fat = Math.round((calories * 0.3) / 9),
    carbs = Math.round((calories - protein * 4 - fat * 9) / 4);
  const fiber =
    p.sex === "M"
      ? age === 18
        ? 38
        : age <= 50
          ? 38
          : 30
      : age === 18
        ? 26
        : age <= 50
          ? 25
          : 21;
  return { base, targets: [calories, protein, carbs, fat, fiber], version };
}
const shift = (s: string, n: number) =>
  new Date(Date.parse(s) + 86400000 * n).toISOString().slice(0, 10);
export function weekly(d: Data, t: string) {
  const end = shift(t, -((new Date(t).getUTCDay() + 6) % 7) - 1),
    start = shift(end, -6);
  const confirmed = Array.from({ length: 7 }, (_, i) => shift(start, i)).filter(
    (day) =>
      d.finished?.[day] &&
      d.finished[day].revision === (d.mealRevision?.[day] ?? 0) &&
      d.meals[day]?.length &&
      d.meals[day].every(
        (x) =>
          Number.isFinite(x.qty) &&
          x.qty > 0 &&
          x.mac.length === 5 &&
          x.mac.every((v) => v !== null && Number.isFinite(v) && v >= 0),
      ),
  );
  const averageIntake = confirmed.length
    ? Math.round(
        confirmed.reduce(
          (n, day) =>
            n +
            d.meals[day].reduce((sum, m) => sum + m.qty * (m.mac[0] ?? 0), 0),
          0,
        ) / confirmed.length,
      )
    : null;
  const activeTarget = d.goals.at(-1)?.targets[0];
  const aligned =
    !!averageIntake &&
    (!activeTarget ||
      Math.abs(averageIntake - activeTarget) * 100 <= activeTarget * 15);
  const all = Object.entries(d.weights)
    .filter(
      ([day, weight]) => day <= end && Number.isFinite(weight) && weight > 0,
    )
    .sort();
  const inWeek = all.filter(([day]) => day >= start),
    prior = all.filter(([day]) => day < start && day >= shift(start, -7));
  const cadence = d.plans.filter((p) => p.since <= end).at(-1)?.cadence;
  const daily = cadence === "Daily",
    monthly = cadence === "Monthly";
  const b = daily ? inWeek : inWeek.slice(-1);
  const a = daily
    ? prior
    : monthly
      ? all.filter(([day]) => day < start && day >= shift(start, -45)).slice(-1)
      : prior.slice(-1);
  const mean = (v: typeof all) => v.reduce((x, y) => x + y[1], 0) / v.length;
  // Compare the centers of the sampled dates, including sparse daily logs.
  const meanDate = (v: typeof all) =>
    v.reduce((sum, [date]) => sum + Date.parse(date), 0) / v.length;
  const span =
    a.length && b.length ? (meanDate(b) - meanDate(a)) / 86400000 : 0;
  const comparable = daily
    ? a.length >= 4 && b.length >= 4
    : monthly
      ? span >= 21
      : span >= 5 && span <= 10;
  const delta = comparable ? mean(b) - mean(a) : null;
  const trend =
    delta === null
      ? undefined
      : Number(((delta / mean(a)) * (7 / span)).toFixed(12));
  return {
    start,
    end,
    confirmed: confirmed.length,
    averageIntake,
    aligned,
    delta,
    trend,
    weight: mean(b),
    dates: [a, b].map((v) => v.map(([s]) => s)),
    ready:
      confirmed.length === 7 &&
      aligned &&
      comparable &&
      !!cadence &&
      d.goals.at(-1)!.since <= start &&
      !d.coachHistory?.[end],
  };
}
