<div align="center">
  <img src="app/icon.svg" width="64" alt="">
  <h1>OnePercent</h1>
  <p>A fitness journal for the meals, workouts and small habits that shape a week.</p>

  [![CI](https://github.com/divyaanshforever/onepercent/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/divyaanshforever/onepercent/actions/workflows/ci.yml)
  ![Next.js](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs)
  ![TypeScript](https://img.shields.io/badge/TypeScript-5-2563eb?logo=typescript&logoColor=white)
  ![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL-115e59?logo=supabase)
  ![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-9a3412?logo=cloudflare&logoColor=white)

  [Try locally](#try-locally) · [Architecture](#architecture) · [Tests](#verification) · [Roadmap](#roadmap)
</div>

![OnePercent dashboard showing a weight trend, nutrient totals, daily checklist and the next workout for a fictional user](docs/screenshots/dashboard.png)

**Phase 3.5 beta** · Public source, invite-only service. This snapshot includes pilot features ahead of the live app. The local demo uses fictional data and runs without an account.

## Try locally

Use Node.js 24 and npm.

```sh
git clone https://github.com/divyaanshforever/onepercent.git
cd onepercent
npm ci
npm run dev -- --hostname 127.0.0.1 --port 3210
```

Open [the dashboard](http://127.0.0.1:3210/). No environment file is needed. Demo changes stay in this browser. Use fictional details, especially on a shared device.

| Try this | Look for |
| --- | --- |
| Open **Nutrition**, uncheck the recurring breakfast, then check it again. | The food log and daily totals update together. |
| Open **Weight** and switch from 7 to 90 days. | The trend expands while individual measurements remain editable. |
| Start a workout and log a set. Reload the page. | The session retains the set so you can keep training. |
| Open **Goals**, choose **Set up nutrition & BMI** and enter sample details. | Review the proposed targets before accepting. Choose a height date that covers earlier weigh-ins to see BMI history. |

Use **Settings → Start fresh** to clear the demo journal. Photo analysis, hosted sign-in and family access require a [connected instance](docs/setup.md).

<details>
<summary><strong>Mobile layout and dark mode</strong></summary>
<p align="center">
  <img src="docs/screenshots/mobile.png" width="25%" alt="Mobile journal with weekly navigation and bottom action bar">
  <img src="docs/screenshots/dark.png" width="72%" alt="Desktop dashboard in dark mode">
</p>
</details>

## Architecture

```mermaid
flowchart LR
  UI["Next.js static app"] --> Model["Typed journal and trend calculations"]
  Model -->|Demo| Local["Browser storage"]
  Model -->|Signed-in session| SB["Supabase Auth and PostgreSQL"]
  UI -->|Opt-in photos| Storage["Private Storage"]
  UI -->|Explicit request| Worker["Cloudflare Worker"]
  Worker -->|Check access| SB
  Worker -->|Allowance and current insights| DO["Private Durable Object per profile"]
  Worker -->|Meal or workout import| AI["Workers AI"]
  Worker -->|Optional habit tips| Groq["Groq"]
```

### Three decisions behind the app

**Keep recurring plans separate from daily entries.** A planned breakfast might include five eggs. Changing today's portion to three preserves tomorrow's plan. When a scan also detects toast, the review can keep the existing eggs and add only the toast. See [food matching](lib/model.ts) and the [journal UI](app/journal.tsx).

**Make nutrition estimates reproducible.** [The calculator](lib/coach.ts) uses versioned equations. Weekly reviews check confirmed meal logs and comparable weigh-ins. Users decide whether to apply a change. AI can explain habits, while target calculations run locally. The adjustment policy is experimental and awaits independent review. See [assumptions and limits](PHASE-3.5.md).

**Check permissions before returning data.** A guardian can receive an activity summary without receiving the teen's journal. [Database functions](supabase/profiles.sql) enforce access, and the [Worker](worker/index.ts) checks consent and quota before contacting a provider. The family pilot uses synthetic accounts pending privacy review.

## Verification

| Command | Coverage |
| --- | --- |
| `npm test` | Nutrition equations, BMI references, weekly windows, Worker routing and PostgreSQL policies in PGlite |
| `npm run test:browser` | Logging, workouts, dark mode and onboarding with the local demo running |
| `npm run test:experience` | Keyboard, responsive layouts, history and reduced motion with the demo running |
| `npm run build` | Type checks and Next.js static export |
| `npm run test:bundle` | Worker dry run after the build |

[GitHub Actions](.github/workflows/ci.yml) runs checks using local fixtures and dummy service settings. Deployments and authenticated staging tests stay separate.

## Roadmap

- **Current beta** · Weight, nutrition, recurring habits, strength sessions, monthly reports and the adaptive coaching pilot.
- **Next** · Validate nutrition adjustments, review family privacy controls and improve exercise progression.
- **Public registration** · Planned after all phases and release checks are complete.

See the [changelog](CHANGELOG.md) for the first recorded source snapshot.

## Rights

© 2026 OnePercent contributors. All rights reserved. See the [copyright notice](LICENSE), [third-party credits](docs/attribution.md) and [GitHub's guidance on viewing and forking public repositories](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/licensing-a-repository).
