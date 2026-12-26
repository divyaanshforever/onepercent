# Stage 1 nutrition calculation review

**Engineering checks passed using synthetic profiles. Independent nutrition review is pending.** Production access stays at stage 0. Stage 1 is for initial suggestions only. Weekly recalculation belongs to stage 2.

## Evidence

- [Health Canada energy equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) provide 16 rows for the two sex categories, four activity levels and two age groups used here. The reference test calculates in integer hundredths and adds the growth term separately at 18. All 1,920 comparisons matched after rounding to kcal/day.
- [Health Canada nutrient tables](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html) supply the age-specific protein reference, fiber values and macronutrient distribution ranges. The app uses a narrower protein range. [Morton et al.](https://bjsm.bmj.com/content/early/2018/01/18/bjsports-2017-097608) studied resistance training in healthy adults. Applicability to an individual depends on their circumstances.
- The grid covers 10 ages × 2 sex categories × 4 activity levels × 2 paces × 6 heights × 8 weights × 4 goals. Of 30,720 combinations, 9,499 returned targets and 21,221 were withheld. Each result was checked against the pilot rules. Energy reconstructed from whole grams was within 2 kcal of the displayed target.
- Missing or invalid sex, nonnumeric measurements, invalid activity, unsupported goals, invalid pace and nonboolean eligibility are rejected. Protein rounding now stays within the 12–24% pilot limits.
- The browser test accepts the displayed targets and reloads with access disabled. Embedded PostgreSQL rejects new coaching history at stage 0, accepts an initial target at stage 1 and rejects a weekly entry at stage 1.

## Reproducible synthetic examples

Both examples use age 25, low activity and gradual pace. The examples test the software and do not prescribe intake.

| Goal | Reference | Height | Weight | Maintenance | Target | Protein | Carbs | Fat | Fiber |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Build muscle | M | 170 cm | 56 kg | 2,558 kcal | 2,686 kcal | 90 g | 379 g | 90 g | 38 g |
| Lean down | F | 160 cm | 65 kg | 2,246 kcal | 2,134 kcal | 78 g | 296 g | 71 g | 25 g |

Run `npm test`, then `npm run build` and `node tests/nutrition.mjs` with the [test settings](../.github/workflows/ci.yml). No real accounts are needed.

## Decisions for independent review

A qualified nutrition reviewer should record approval or revisions to the [pilot rules](../PHASE-3.5.md) before enabling suggestions. Review the ±5% and ±10% offsets, 300 kcal cap, calorie and BMI exclusions, protein assumptions and the use of age 18–19 maintenance estimates with adult BMI eligibility cutoffs. Consider how stale weigh-ins, activity self-selection and changes in health status affect eligibility. The tests establish arithmetic and software behavior. They cannot predict individual energy needs or validate outcomes over time.

After review, deploy the reviewed build and enable stage 1 only for approved adult testers. Check acceptance and reload with a dedicated account. Leave weekly adjustments and family access disabled.
