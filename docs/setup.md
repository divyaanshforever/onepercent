# Running a connected instance

## Account mode

Run `npm run build` and `npm start`, then visit http://localhost:3000. This serves the production app using the configured Supabase account. It is separate from the preview on port 3210. The local static server deliberately returns an unavailable message for AI requests. Cloudflare Workers handles those in deployment. The Google button requires OAuth credentials in the Supabase dashboard.

## Connect a private pilot

For an existing pre-3.5 instance, review [the migration checklist](../PHASE-3.5.md) before deployment. Never point a test run at production.

1. For a new test project, run [setup.sql](../supabase/setup.sql), [guard.sql](../supabase/guard.sql), [normalize_invites.sql](../supabase/normalize_invites.sql) and [profiles.sql](../supabase/profiles.sql) once in the SQL editor. The database trigger enforces invitations. For a clearer registration error, optionally enable the **Before User Created** hook using `public.invite_only` under Authentication → Hooks. Keep email verification enabled. Limit sign-in methods to email/password and Google. Configure Google OAuth using the callback URL supplied by Supabase. Set up SMTP for confirmation and recovery email.
2. Add each allowed address in the SQL editor with `insert into public.invites(email) values (lower('friend@example.org')) on conflict do nothing;`. A member can register with the invited address or use the corresponding Google account. Removing that row revokes database, storage and AI access on subsequent requests. Already issued signed photo URLs last up to 90 seconds.
3. Set the Supabase site URL to the actual HTTPS app origin and allow both that origin and its `/?reset=1` recovery URL. For local integration testing add the exact local origin and recovery URL too. Keep the development preview separate.
4. The current project uses gitignored `.env.production.local` so development stays in preview mode. For a new backend create `.env.production.local` with the two public build settings below. Use the project's publishable key. Never use a service-role key in a browser.

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE
```

5. Sign into the intended Cloudflare Free account with `npx wrangler login`. Choose a unique Worker name in wrangler.jsonc and deploy with `npm run deploy`. The build preflight blocks missing public configuration. The Worker serves static files and routes /api/* to its handler. Confirm the production URL in the Supabase redirect settings.
6. In the same Worker add the Groq secret with the CLI. The deploy script already passes the public Supabase settings to the Worker. Enter the Groq key only at the prompt. Enable Groq Zero Data Retention and use a dedicated free organization before enabling real coaching. Keep Cloudflare on Workers Free. Billing controls belong to the provider accounts.

```sh
npx wrangler secret put GROQ_API_KEY
```

7. Check both login methods with invited addresses, reject an uninvited email, and exercise password recovery. Test with two separate browser profiles. Verify that each sees only its own records and photos. Save on one device, focus the second device and verify the change. Use non-sensitive test meals, a screenshot and a short PDF to check the AI responses and Worker CPU usage. Confirm that turning off photo saving creates no storage object. Verify a quota failure leaves manual logging available.

## Implementation notes

Each account has one versioned JSON journal row protected by PostgreSQL row-level security. This keeps multi-item saves atomic for a small pilot. Concurrent writes use a revision check. A stale save asks the user to reload instead of overwriting a newer journal. Photos are separate private objects. A larger rollout should split histories across indexed rows before journals grow large.

Weekly estimates run locally. Sending a goal and activity context for Groq habit tips requires a click. The Worker caps analysis at 20 successful requests per profile per local day with at most 25 attempts, including failures. Stage 2 reserves one daily and one weekly slot until generated. A cached weekly review frees the weekly slot on later days. Provider limits can be lower and are shared by the group. There is no paid fallback. Scanned PDFs may use one request per page. Provider integration requires a Worker with AI and QUOTA bindings. Uploads for analysis reach the provider even when the photo is not saved. Nutrition values are estimates. Blank fields are unknown and excluded from totals. Compare suspected duplicates with existing servings during review.

## Checks

- `npm test` runs local logic, mocked Worker and embedded PostgreSQL tests. The database test supplies stand-ins for Supabase auth and storage schemas.
- `npm run test:browser` runs Playwright against the sample preview on port 3210. Install Chromium with `npx playwright install chromium` if needed.
- `npm run build` checks types and generates out/. Without public configuration the production export shows a setup message.
- `npm run test:bundle` validates the current export and Worker bundle locally without uploading.

### Mixed meal review

Choose **Nutrition → Add meal**, attach a photo or describe the food, and select **Estimate with AI**. Review individual servings and expand nutrition details to correct estimates. The app compares normalized food names with entries on the selected journal date. Likely matches stay unchecked. Select a match to add a second serving, or deselect any missed duplicate. Similar names can refer to different foods. Only Save changes the journal.

A private photo is shared across the new entries from that scan. Cleanup runs after the final reference is removed or if the journal rejects a new upload. Storage and journal writes are separate requests. Interrupted connections can leave a private copy behind. Micronutrients are per-serving notes. Numeric totals cover calories, protein, carbs, fat and fiber.

After building with the production settings, run `node tests/nutrition.mjs` with Playwright Chromium installed. It intercepts network requests and simulates a dedicated account, meal responses, storage and journal writes. It also checks optional weight targets and daily, weekly and monthly weigh-ins for gain and loss across February’s end. Live AI estimates and Supabase bucket operations require a separate authenticated check.


### Optional integration settings

- For the signed-out live smoke test, set `ONEPERCENT_LIVE_ORIGIN` and the public Supabase settings in the ignored `.env.production.local` file. Run `FORMA_LIVE=1 node tests/production.mjs` only against an instance you manage.
- The isolated test scripts expect `OP_TEST_PROJECT_REF` in `.env.staging.local`. It must match the dedicated test URL. Keep the synthetic account passwords in the ignored `.env.op-fixture` file. See the [pilot checklist](../PHASE-3.5.md).
- CI uses a reserved `.invalid` host and intercepted responses for connected screens. The workflow has read-only repository access and does not publish builds.

### Phase 5.1 integration checks

Use the isolated project and synthetic account only. Populate the ignored `.dev.vars.optest` with the test Worker settings (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `GROQ_API_KEY`). The two Supabase settings must match the project in `.env.staging.local`. The smoke test uses `OP_TEST_PROJECT_REF` and the dedicated adult fixture password in `.env.op-fixture`.

```sh
npx wrangler dev --config wrangler.test.jsonc --env-file .dev.vars.optest --ip 127.0.0.1 --port 8796
# From another terminal
node tests/ai-live.mjs
```

Use `--imports-only` or `--coach-only` to isolate each service. Restart the local Worker after changing secrets. These checks consume real inference allowance. The test Worker keeps usage state locally.

The SQLite Durable Object migration runs on first deployment. Its counter starts fresh, so schedule the cutover near local midnight. The old database counter is no longer consulted by the Worker. A hold expires after one minute if the Worker exits before settling. Only current daily and weekly responses are cached, with expiry at the next local midnight and Monday respectively. The Worker stores no chat history. Chat and automatic insight requests require explicit consent. The app does not initiate automatic requests yet.

### Phase 5.2 coach chat

Open `/?view=coach` on a Stage 2 personal profile. The local demo simulates replies and usage. Connected sessions send the question and up to four recent exchanges with each request. The optional **Use my journal** checkbox includes the goal and relevant summaries shown under **Details**. Clearing the checkbox excludes earlier exchanges from future requests. New chat, refresh, sign-out and profile changes clear the in-memory thread. The app does not write messages to the journal or browser storage. External processing still depends on the service's retention settings.

The authenticated usage check shows remaining interactive requests after reservations and retry limits. It does not run inference. Deploy the updated Worker and UI together. Run `npm test` and `node tests/nutrition.mjs` after building to check usage accounting, privacy, retries and navigation.
