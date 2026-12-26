import { lifts } from "./lifts.ts";
import type { Session } from "./model";
const regions: Record<string, string> = {
  pectorals: "Chest",
  "upper pectorals": "Chest",
  "anterior deltoids": "Front delts",
  "rear deltoids": "Rear delts",
  "posterior deltoids": "Rear delts",
  "lateral deltoids": "Side delts",
  triceps: "Triceps",
  "triceps long head": "Triceps",
  biceps: "Biceps",
  "biceps (stabilization)": "Biceps",
  brachialis: "Biceps",
  brachioradialis: "Forearms",
  "forearm flexors": "Forearms",
  lats: "Lats",
  "mid-back": "Upper back",
  "upper trapezius": "Traps",
  trapezius: "Traps",
  "lower trapezius": "Upper back",
  "mid trapezius": "Upper back",
  rhomboids: "Upper back",
  "spinal erectors": "Lower back",
  "rectus abdominis": "Abs",
  obliques: "Obliques",
  "hip flexors": "Hip flexors",
  quadriceps: "Quads",
  hamstrings: "Hamstrings",
  adductors: "Adductors",
  glutes: "Glutes",
  "gluteus medius": "Glutes",
  "gluteus minimus": "Glutes",
  gastrocnemius: "Calves",
  soleus: "Calves",
};
export function engagement(workout?: Session) {
  const scores: Record<string, number> = {};
  for (const name of workout?.moves || []) {
    const count = workout?.sets[name]?.length || 0;
    const lift = lifts[name];
    if (!count || !lift) continue;
    const primary = regions[lift.primary.toLowerCase()];
    const secondary = new Set(
      lift.secondary
        .toLowerCase()
        .split(", ")
        .map((key) => regions[key]),
    );
    scores[primary] = (scores[primary] || 0) + count;
    for (const region of secondary)
      if (region && region !== primary)
        scores[region] = (scores[region] || 0) + count / 2;
  }
  return scores;
}
