import { date, latest, shift, total, type Data } from "./model.ts";

export type Turn = { question: string; answer: string };
export function summary(d: Data, day: string, question: string) {
  const result: Record<string, string> = { Goal: latest(d.goals, day).kind };
  const week = Array.from({ length: 7 }, (_, i) => shift(day, -i));
  if (
    /train|workout|exercise|gym|lift|session|rest|recovery|muscle|routine|progress|today|week|consisten/i.test(
      question,
    )
  ) {
    const split = latest(d.plans, day).split[date(day).getDay()];
    result.Training =
      week.filter((k) => d.sessions[k]?.done).length +
      " completed sessions in the last 7 days. " +
      (d.restDays?.[day]
        ? "Rest day today."
        : (d.sessions[day] ?? split).moves.length +
          " exercises on today's plan.");
  }
  if (
    /food|meal|eat|diet|protein|macro|carb|nutrition|calorie|fuel|today|breakfast|lunch|dinner/i.test(
      question,
    )
  ) {
    const foods = d.meals[day] ?? [];
    const [kcal, protein] = total(foods);
    result.Nutrition = foods.length
      ? "Logged today so far, " +
        [kcal, protein]
          .map((n, i) =>
            foods.every((f) => f.mac[i] != null)
              ? Math.round(n) + (i ? " g protein" : " kcal")
              : i
                ? "protein unknown"
                : "calories unknown",
          )
          .join(", ") +
        "."
      : "No food logged today.";
  }
  if (
    /weight|weigh|bulk|cutting|progress|scale|gain|losing|lose/i.test(question)
  ) {
    const weights = week.map((k) => d.weights[k]).filter(Boolean);
    result.Weight = weights.length
      ? "Last 7 days, " +
        weights.length +
        " weigh-ins, average " +
        (weights.reduce((a, b) => a + b, 0) / weights.length).toFixed(1) +
        " " +
        d.unit +
        "."
      : "No weigh-ins in the last 7 days.";
  }
  return result;
}
export function chatText(
  question: string,
  history: Turn[],
  journal?: Record<string, string>,
) {
  const recent = history.slice(-4);
  while (
    recent.length &&
    JSON.stringify({ question, recent, journal }).length > 16000
  )
    recent.shift();
  return JSON.stringify({ question, recent, journal });
}
