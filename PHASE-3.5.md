# OnePercent · nutrition, BMI and family pilot

## Try the app

Run `npm run dev -- --hostname 127.0.0.1 --port 3210`. Open [Goals](http://127.0.0.1:3210/?view=goals) and choose **Set up nutrition & BMI**. Use synthetic information in local preview. The local demo saves to browser storage and enables both calculator stages. Existing live accounts use the profiles migration. New accounts default to tracking only.

Enter height in cm and the first day it applies. Correcting a height at the same effective date updates its measurements. A later date preserves previous heights. Weight shows a BMI chart and dated history. Missing height leaves BMI unavailable. Under age two, the journal records measurements only. Ages two through nineteen use age and sex percentiles. At 20 adult categories start. These are screening measures.

Use **Nutrition → Confirm finished day** after logging everything. **Still logging** reopens the day. An edit also reopens it. Goals shows the latest complete Monday–Sunday period in the journal time zone. A proposal updates targets only on acceptance. The old target stays associated with earlier days. Groq habit tips are optional and require a separate provider key.

## Calculation and release review

- [Health Canada energy equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) supply age, height, weight and activity coefficients. Age 18 uses the 14–18 branch. The adult equation starts at 19. Usual activity includes training. Frequency and duration provide context, so exercise is counted once.
- [CDC extended BMI reference](https://www.cdc.gov/growthcharts/extended-bmi-data-files.htm) supplies lib/cdc.json, columns sex, age in months, L, M, S, sigma and P95. The implementation uses completed age months, central monthly rows, LMS below P95 and the extended upper distribution above it. The independent BMI examples round to 19.4 and 25.4.
- [Macronutrient references](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html) and [resistance training evidence](https://pubmed.ncbi.nlm.nih.gov/28698222/) inform the pilot. The following are provisional product settings. The restricted beta labels estimates as experimental. Independent nutrition review is pending before wider release.

| Pilot setting | Current implementation |
| --- | --- |
| Eligibility | Adults who affirm eligibility. No automated suggestions when age, height, sex or weight is missing, or when pregnancy, breastfeeding or a clinician-managed diet applies. Ages 18–19 get tracking only. |
| Goal adjustment | Gradual 5% or moderate 10% in the chosen direction, capped at 300 kcal/day including the trend adjustment. Maintenance stays at baseline. No forecast of a guaranteed rate. |
| Exclusions | Outside ages 20–100, height 120–230 cm, BMI 18.5 to below 40 or energy range 1500–4500 kcal, suppress suggestions. Suppress loss suggestions below BMI 25 and stop at a reached goal. These bounds are pilot restrictions, not personal advice. |
| Nutrients | Pilot starts at 1.6 g/kg protein for Build muscle, otherwise 1.2, bounded by 12–24% of energy. Fat uses 30%. Carbs use remaining energy. Fiber uses age and sex reference values. |
| Evidence | Seven confirmed days with known nutrients and unchanged meal revisions. If a calorie target exists, require average logged intake within 15%. No repeated acceptance for the same review. |
| Weights | At least four logged days per week for daily averages. Weekly entries must be 5–10 days apart. Monthly observations must span at least 21 days within the comparison window. If no new weight is available the review waits. |
| Trend | For a directional goal, normalize the change by elapsed weeks. A near-flat change below 0.1% moves the proposal 50 kcal further in the goal direction. A change over 0.5% in the goal direction reduces the adjustment by 50 kcal. Suppress directional recalculation above 1% absolute change. |

## Deployment boundaries

1. The separate **OnePercent Test** project is in Mumbai. Its initial migration applied setup.sql, guard.sql, normalize_invites.sql and profiles.sql in order. On an existing OnePercent project apply **only** supabase/profiles.sql after backup and rehearsal. It creates private profile records, preserves personal journals and adds restricted functions. Deploy the corresponding Worker and frontend together. The build now depends on op_profile.
2. Profile stage 0 keeps suggestions off. It allows tracking and BMI. Stage 1 lets selected independent testers aged 20–100 calculate experimental targets after confirming eligibility. Stage 2 also enables completion and weekly adjustments. Family access is a separate flag. Keep flags off by default. Keep weekly and family features off during the restricted Stage 1 beta. Obtain independent review before wider rollout. Changes to these flags require database administration.
3. Before enabling family access, review local consent, guardian verification, deletion, retention, recovery and provider obligations. Under 13 the guardian manages the journal. At 13 only aggregate activity is returned by default. A verified teen links a fresh account in onboarding with a one-time code valid for 24 hours. Optional sharing of latest weight and today's food names lasts up to seven days. Photos, BMI and notes stay private. Guardian consent and teen confirmation are both required for each teen scan. At 18 access ends and the subject may opt back in.
4. Account recovery for an unclaimed adult profile requires support. Verify ownership independently. Never return journal contents to a former guardian. After verification, an administrator can bind a new short-lived claim to the adult’s own confirmed, invited email in the private profile, then use the normal claim flow. There is no automated identity verification or self-service recovery for that case.
5. Roll back by stopping access to affected features and disabling pilot flags. Preserve journals and access restrictions. Restore a compatible build. Do not restore unrestricted legacy coaching routes or the old storage policy for family profiles. Previously issued file links may survive until expiration. New photo reads use authenticated downloads with a fresh cache nonce.
6. Supabase security checks flagged callable definer functions and private RLS tables with no client policies. The restricted RPCs check membership, and the private tables deny direct access by design. Leaked-password protection was flagged as disabled on test. Review before wider release.

## Verification

- `npm test` covers equations across 16 coefficient combinations, CDC checks, food and weight logic, Worker routing, migration rollback and repeat execution, access boundaries, consent and age transitions in embedded PostgreSQL.
- `npm run test:browser` and `npm run test:experience` use the preview on port 3210. After `npm run build`, run `node tests/nutrition.mjs` for the production UI with isolated fixtures, then `npm run test:bundle` for the Worker dry run.
- The gitignored .env.staging.local and .env.op-fixture files are restricted to this workspace. Keep test credentials out of client builds. The staging tests refuse production URLs. Run `npx wrangler dev --config wrangler.test.jsonc --env-file .dev.vars.optest --ip 127.0.0.1 --port 8796` and `node tests/staging.mjs` for isolated storage, consent checks and a live Cloudflare scan with synthetic input. This consumes AI allowance. The local Worker does not publish a new public site.
- For the dedicated browser test, build with `node --env-file=.env.staging.local node_modules/next/dist/bin/next build --webpack`, copy out into test-results/op-stage, then rebuild with `npm run build` to restore the production artifact. Run `node tests/staging-browser.mjs`. The synthetic seven-day fixture tests review acceptance, prior target retention and reload. It does not replace longitudinal observation or independent review of the pilot thresholds.

### Stage 2 predeployment validation

The restricted weekly review passed a signed-in mobile browser walkthrough on OnePercent Test using a fresh synthetic week. Acceptance advanced the journal revision once, kept the previous goal, dated the new target in UTC and persisted the completed review across reload. The original synthetic journal contents were restored afterward.

The 17 automated tests cover daily, weekly and monthly measurements, trend thresholds in both directions, calorie caps, stale meal confirmations, duplicate weeks, history retention and stage permissions. The production export passed synthetic browser checks and the Worker bundle passed a dry run. These checks cover software behavior. A real weekly cycle with consenting testers and independent review of the adjustment settings are still pending.
