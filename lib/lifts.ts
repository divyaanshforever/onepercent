// Tiers express an editorial preference for training the listed primary muscle.
type Lift = { group: string; primary: string; secondary: string; tier: string };
export const lifts: Record<string, Lift> = {};
function family(
  group: string,
  primary: string,
  secondary: string,
  tiers: Record<string, string[]>,
) {
  for (const [tier, names] of Object.entries(tiers))
    for (const name of names) lifts[name] = { group, primary, secondary, tier };
}
family("Chest", "Pectorals", "Anterior deltoids, triceps", {
  S: ["Chest press", "Incline machine press"],
  A: [
    "Barbell bench press",
    "Incline dumbbell press",
    "Flat dumbbell press",
    "Incline barbell press",
    "Push-up",
    "Smith bench press",
  ],
  B: ["Dips", "Floor press"],
});
family("Chest", "Pectorals", "Anterior deltoids, biceps (stabilization)", {
  S: ["Cable fly", "Pec deck"],
  B: ["Dumbbell fly"],
});
family("Back", "Lats", "Biceps, brachialis, lower trapezius", {
  S: ["Lat pulldown", "Neutral-grip pulldown"],
  A: ["Pull-up", "Chin-up", "Single-arm pulldown"],
});
family("Back", "Lats", "Posterior deltoids, triceps long head", {
  A: ["Straight-arm pulldown", "Cable pullover"],
});
family("Back", "Mid-back", "Lats, rear deltoids, biceps", {
  S: ["Chest-supported row", "Machine row"],
  A: [
    "Seated cable row",
    "Single-arm row",
    "Barbell row",
    "T-bar row",
    "Inverted row",
  ],
});
family("Back", "Glutes", "Hamstrings, spinal erectors, quadriceps, trapezius", {
  B: ["Deadlift", "Trap-bar deadlift"],
});
family("Back", "Rear deltoids", "Mid trapezius, rhomboids, external rotators", {
  A: ["Face pull"],
});
family("Back", "Upper trapezius", "Forearm flexors, levator scapulae", {
  A: ["Dumbbell shrug", "Barbell shrug"],
});
family("Legs", "Quadriceps", "Glutes, adductors", {
  S: ["Leg press", "Hack squat", "Pendulum squat"],
  A: [
    "Back squat",
    "Front squat",
    "Bulgarian split squat",
    "Smith squat",
    "Walking lunge",
    "Reverse lunge",
    "Step-up",
  ],
  B: ["Goblet squat"],
});
family("Legs", "Quadriceps", "Hip and trunk stabilizers", {
  S: ["Leg extension"],
  A: ["Single-leg extension"],
});
family("Legs", "Hamstrings", "Glutes, spinal erectors", {
  S: ["Romanian deadlift"],
  A: ["Dumbbell Romanian deadlift", "Single-leg Romanian deadlift"],
});
family("Legs", "Hamstrings", "Gastrocnemius", {
  S: ["Leg curl", "Seated leg curl"],
  A: ["Nordic curl", "Standing leg curl"],
});
family("Legs", "Glutes", "Hamstrings, adductors", {
  S: ["Hip thrust"],
  A: ["Glute bridge", "Cable kickback"],
});
family("Legs", "Gluteus medius", "Gluteus minimus, tensor fasciae latae", {
  A: ["Hip abduction", "Cable hip abduction"],
});
family("Legs", "Gastrocnemius", "Soleus", {
  A: ["Calf raise", "Leg press calf raise"],
});
family("Legs", "Soleus", "Gastrocnemius", { A: ["Seated calf raise"] });
family("Shoulders", "Anterior deltoids", "Triceps, lateral deltoids", {
  S: ["Machine shoulder press"],
  A: ["Overhead press", "Seated dumbbell press", "Arnold press"],
});
family("Shoulders", "Anterior deltoids", "Upper pectorals, serratus anterior", {
  B: ["Front raise"],
});
family("Shoulders", "Lateral deltoids", "Supraspinatus, upper trapezius", {
  S: ["Cable lateral raise", "Machine lateral raise"],
  A: ["Lateral raise"],
});
family("Shoulders", "Rear deltoids", "Mid trapezius, rhomboids", {
  S: ["Reverse pec deck"],
  A: ["Rear delt fly", "Rear delt cable fly"],
});
family("Arms", "Biceps", "Brachialis, brachioradialis", {
  S: ["Preacher curl", "Cable curl"],
  A: [
    "Biceps curl",
    "Incline dumbbell curl",
    "EZ-bar curl",
    "Concentration curl",
  ],
});
family("Arms", "Brachialis", "Brachioradialis, biceps", {
  A: ["Hammer curl", "Reverse curl"],
});
family("Arms", "Triceps", "Shoulder and forearm stabilizers", {
  S: ["Overhead cable extension"],
  A: [
    "Overhead extension",
    "Triceps pushdown",
    "Skull crusher",
    "Single-arm pushdown",
  ],
});
family("Arms", "Triceps", "Pectorals, anterior deltoids", {
  A: ["Close-grip bench press"],
});
family("Core", "Rectus abdominis", "Obliques", {
  S: ["Cable crunch", "Machine crunch"],
  A: ["Reverse crunch", "Ab wheel rollout"],
  B: ["Sit-up"],
});
family("Core", "Hip flexors", "Rectus abdominis, obliques", {
  A: ["Hanging leg raise", "Hanging knee raise"],
});
family("Core", "Obliques", "Rectus abdominis, spinal stabilizers", {
  A: ["Pallof press", "Cable woodchop"],
  B: ["Russian twist"],
});
