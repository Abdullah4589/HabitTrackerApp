# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Rules

Hard rules for anyone — human or agent — working in this repo. The rest of this
file is *description*; this section is *prescription*. Where a rule is enforced by
a hook or by CI it says so, because an enforced rule and a written one are not the
same thing: written rules describe intent, enforced rules survive a bad day.

### Secrets

- **Never write a credential into the repo.** Not in source, not in a test, not in
  a commit message, not in a comment. *(Enforced: `.claude/hooks/block-secret-writes.mjs`
  refuses writes to `.env*`, `*.pem`, `*.key`, keystores and similar.)*
- The OpenRouter key lives only in Supabase Edge Function secrets. The two Supabase
  values live only in the developer's local `.env`, which they edit by hand.
- Adding a new environment variable means adding it to `.env.example` with a
  **placeholder** value, so the next developer knows it exists.
- `EXPO_PUBLIC_*` variables are inlined into the client bundle at build time and are
  therefore public. Never put a secret behind that prefix.

### Code and structure

- New date logic goes through `src/date.ts`. Never derive a date key from
  `toISOString()` — see the constraint in *Key constraints* below.
- Screens live in `app/`, reusable logic in `src/`. A screen file should not contain
  business logic worth unit-testing; move it to `src/` and test it there.
- Use the tokens in `src/theme.ts` for colour, spacing, and radius. No hard-coded hex.
- Match the surrounding code: same naming, same comment density, same idiom. A diff
  that reads as though a different person wrote it is a diff that needs revising.
- Don't add abstraction for a second caller that doesn't exist yet.

### Testing

- **A bug fix lands with a test that fails on the old code.** Not "a test" — a test
  you have actually watched fail before the fix and pass after it. Three of the four
  bugs listed under *Recently fixed* were silent, and a test that cannot fail would
  not have caught any of them.
- `npm test` (typecheck + unit) must pass before every commit. *(Enforced: the
  `PostToolUse` typecheck hook runs after every TypeScript edit and reports failures
  immediately; CI runs the full gate on every PR.)*
- Tests must never require real credentials. Playwright supplies placeholder Supabase
  values and intercepts the network calls it asserts on.
- Date-sensitive logic needs a timezone test. CI runs the unit suite under UTC, +5,
  −8 and +14 — a date bug invisible at UTC+0 fails there instead of in a user's streak.

### Git and GitHub workflow

- **`main` is only ever updated by merging a pull request whose CI passed.**
  *(Enforced: `.claude/hooks/block-risky-git.mjs` refuses pushes that name `main`, and a bare `git push` while `main` is checked out. Branch protection on GitHub is the durable version — the hook only guards this working copy.)*
- Work happens on a branch named `type/short-description` (`fix/`, `feat/`, `test/`,
  `docs/`, `chore/`).
- **Never force-push, never `--no-verify`, never `git reset --hard` on someone's
  behalf.** *(Enforced: same hook.)* If history genuinely needs rewriting, explain why
  and let the user run it.
- Commit messages say *why*, not just *what*. If a commit fixes something subtle,
  the message explains how it stayed hidden.
- Never commit build output. `dist/`, `playwright-report/`, `test-results/` and
  `.env*` are gitignored — if something needs a `git add -f`, that is a signal to stop.

### Deployments

- Deployment is CI's job, never a local `vercel --prod` or `eas submit` from a laptop.
  A deploy that only one machine can reproduce is not a deploy.
- **Nothing reaches production without the full suite green** — typecheck, unit tests
  across all four timezones, and Playwright e2e. *(Enforced: `deploy.yml` declares
  `needs: [preflight, quality, e2e]`, so a red test blocks the deploy job rather than
  warning about it.)* The `preflight` job only reports whether deploy secrets exist, so
  the deploy **skips** rather than fails when deployment is not configured; it can never
  let a failing test through.
- Production deploys run only from `main`.
- A database change is a migration file committed to `supabase/`, applied through the
  same reviewed path as code. Never hand-edit production schema to match local state.
- Edge Function changes ship separately from the app bundle. Deploying the client does
  not deploy `supabase/functions/` — say so explicitly when a change spans both.

### When a rule is wrong

Rules that block correct work are bugs in the rules. Say which rule is in the way and
why, propose the change, and let the user decide — do not route around it, and do not
silently disable a hook to get unblocked.

## Agents and automation

### Subagents (`.claude/agents/`)

Three specialists, each scoped narrowly enough to be trustworthy. Hand work to one
rather than doing it in the main thread when the task is self-contained and the
main thread's context is better spent elsewhere.

| Agent | Use it for | Notes |
|---|---|---|
| `regression-test-writer` | Turning a described bug into a test that fails on current code | Writes the test, never the fix. Must watch it fail and quote the failure. |
| `backend-security-reviewer` | Reviewing `supabase/`, RLS, secret handling before a deploy | Read-only. Reports severity + `file:line` + fix; says plainly when something is fine. |
| `docs-drift-auditor` | Checking the docs still describe the code | Read-only. Every "enforced by a hook" claim gets verified against the actual config. |

Two rules apply to all three: the read-only agents report, they do not patch (the
caller decides what changes), and none of them may weaken an assertion or manufacture a
finding to look productive. A review that invents problems trains people to ignore it.

### Scheduled loop (`.github/workflows/nightly-e2e.yml`)

Runs the e2e suite against the **deployed** site at 02:00 UTC daily, which is a
different question from CI: CI proves the code was correct when it merged, this proves
production is still correct now. It catches expired credentials, a bad deploy, and
upstream changes, none of which touch the repo.

The handoff is the point. A failing run that nobody reads is the same as no run, so a
failure **opens a labelled issue** with the Playwright output and a triage checklist,
and a later passing run **closes it automatically**. Repeat failures comment on the
existing issue rather than opening one per night, because a tracker full of duplicates
gets muted.

Requires the `PRODUCTION_URL` repository variable. `PLAYWRIGHT_BASE_URL` points the
suite at a deployed URL and skips the local `webServer` entirely, since booting a local
server while testing a remote one would be quietly misleading.

## Commands

```bash
npm start                  # start Expo dev server (scan QR with Expo Go)
npm run android            # launch on Android emulator/device
npm run ios                # launch on iOS simulator/device
npm run web                # launch in browser
npx expo start --clear     # start with Metro cache wiped (use when modules feel stale)
```

```bash
npm test                   # typecheck + unit tests (the pre-commit gate)
npm run typecheck          # tsc --noEmit
npm run test:unit          # Jest (store, AI stats, date helpers)
npm run test:unit:tz       # the unit suite under UTC, +5, -8 and +14 (Linux/macOS only)
npm run test:e2e           # Playwright against the Expo web build
```

Playwright boots the web server itself (see `webServer` in `playwright.config.ts`)
and uses placeholder Supabase credentials — tests must never require real secrets.
CI runs all of the above on every pull request, and on pushes to `main` (`.github/workflows/ci.yml`). A push to a feature branch with no PR open runs nothing — open the PR to get a verdict.

**`test:unit:tz` is a no-op on Windows.** Node there does not pick up a `TZ` set by
the shell (`process.env.TZ` is `undefined` and the offset never changes), so all four
runs execute in the machine's own zone and prove nothing. **CI is the authoritative
timezone check** — it runs on Linux, where `TZ` works. This is not theoretical: the
matrix caught a real fixture bug at UTC+14 that four "passing" local runs had missed.

## Environment

Copy `.env.example` to `.env` and fill in the two Supabase values. All `.env*` files are gitignored.

```
EXPO_PUBLIC_SUPABASE_URL=...
EXPO_PUBLIC_SUPABASE_ANON_KEY=...
```

The OpenRouter API key is **not** stored in `.env` — it lives in Supabase Edge Function secrets (`Dashboard → Edge Functions → Manage secrets → OPENROUTER_API_KEY`).

## Architecture

### Routing

Expo Router v3 (file-based). Auth gates everything:

- `app/index.tsx` — checks `isHydrating` (shows spinner), then `userId` (redirects to `/auth` if null), then `onboardingComplete` (redirects to `/onboarding` or `/(tabs)`)
- `app/auth/` — sign-in (`index.tsx`) and sign-up (`sign-up.tsx`) screens; a Stack defined in `app/auth/_layout.tsx`. `forgot-password.tsx` and `reset-password.tsx` are registered in the same layout and reachable from the "Forgot password?" link on the sign-in screen.
- `app/onboarding.tsx` — 5-step linear flow; calls `completeOnboarding()` then `router.replace('/(tabs)')`
- `app/(tabs)/` — three tabs: Today (`index`), History, Challenges
- `app/habit-modal.tsx` — add/edit habit as a bottom-sheet modal
- `app/_layout.tsx` — root Stack; subscribes to `supabase.auth.onAuthStateChange` and calls `hydrateFromRemote(userId)` on sign-in or `clearUserData()` on sign-out

### State — `src/store.ts`

Single Zustand store persisted to AsyncStorage under `habit-tracker-store`. `partialize` excludes `userId` and `isHydrating` — these come from the live Supabase session and must never be persisted.

**Auth/session fields (not persisted):**
- `userId: string | null` — set by `hydrateFromRemote`; null means unauthenticated
- `isHydrating: boolean` — true until first `onAuthStateChange` fires; prevents premature routing

**`hydrateFromRemote(userId)`** — called once per sign-in. Pulls all remote data via `pullAll` + `pullAIInsights` and replaces local cache. If no profile row exists (user predates the trigger), it pushes local data up first to satisfy FK constraints, then sets `isHydrating: false`.

**Local-first sync pattern** — every mutation updates Zustand immediately (optimistic), then fire-and-forgets a background push to Supabase. Errors are logged but never surface to the user.

**Key store actions:**
- `completeOnboarding(userName, firstHabit)` — chains `pushProfile → pushHabit + pushChallenge` (never race, profile must exist first for FK)
- `logHabit(habitId)` → `'incremented' | 'completed' | 'already_done'`; auto-marks challenge days on completion
- `unlogHabit(habitId)` — decrements today's log; deletes the row when count reaches 0
- `updateUserName(name)` — updates store + syncs profile to Supabase
- `fetchAIInsight(type)` — calls `src/ai.ts → supabase.functions.invoke('ai-insights', ...)`; stores result in `aiInsights[]`

### Supabase — `src/supabase.ts` / `src/sync.ts`

`src/supabase.ts` — Supabase JS v2 client configured with AsyncStorage for cross-platform session persistence.

`src/sync.ts` — all push/pull helpers. **Supabase never throws**; every function uses a `check(label, error)` helper that throws when `error` is truthy so callers can catch real failures. Functions: `pushProfile`, `pushHabit`, `pushHabitLog`, `pushChallenge`, `deleteHabitRemote`, `deleteHabitLog`, `pushAll` (bulk first-login), `pullAll`, `pullAIInsights`.

### AI Coaching — `src/ai.ts` + `supabase/functions/ai-insights/`

`src/ai.ts` — computes `HabitStat[]` from local logs, then calls the Edge Function via `supabase.functions.invoke`. The Edge Function verifies the user JWT, calls OpenRouter (`anthropic/claude-haiku-4-5`, max 300 tokens), saves the result to `ai_insights` table via service-role key (bypasses RLS), and returns `{ id, type, content, generatedAt }`.

Three insight types: `nudge` (coaching tip), `weekly_summary`, `monthly_summary`.

### Data model — `src/types.ts`

- `Habit` — `type: 'daily' | 'volume'`; `targetCount` is 1 for daily, 2–20 for volume
- `HabitLog` — one record per habit per calendar date; `fullyCompletedAt` is set when `completedCount >= targetCount`
- `Challenge` — `completedDays: string[]` (ISO date strings); a day is counted when any `habitIds` habit is fully logged
- `AIInsight` — `type: 'nudge' | 'weekly_summary' | 'monthly_summary'`; pulled from remote on hydration, not persisted locally

### Database — `supabase/schema.sql`

Tables: `profiles`, `habits`, `habit_logs`, `challenges`, `ai_insights`. All have RLS (`auth.uid() = user_id`). A trigger `handle_new_user` auto-creates a `profiles` row on sign-up. Run the full schema in the Supabase SQL Editor when setting up a new project.

### Other modules

**Platform split for audio** — `src/sound.native.ts` uses `expo-audio`; `src/sound.ts` is a web no-op. Metro resolves `.native.ts` automatically — never import the `.native` file directly.

**Notifications** — `src/notifications.ts` dynamically `require`s `expo-notifications` behind an `isExpoGo` guard. Push notifications are unavailable in Expo Go; use a development build.

**Theme** — `src/theme.ts` exports `Colors`, `HabitColors`, `Radii`, `Spacing`. Dark theme (`bg: #0F172A`). Always use these tokens.

**App scheme** — `habittrackerapp://` (defined in `app.json`). Required for any deep-link or OAuth redirect work; must be added to Supabase's allowed redirect URLs list.

## Key constraints

- Expo SDK 56 / React Native 0.85.3 / React 19. Check versioned docs before using any Expo API.
- `expo-notifications` must stay behind the `isExpoGo` guard or it will crash in Expo Go.
- Streak and consistency logic treats calendar dates as `YYYY-MM-DD` strings in **local device time**. Always derive them through `src/date.ts` (`todayKey`, `dateKey`, `parseDateKey`, `addDays`). Never use `toISOString().split('T')[0]` for a date key — it rolls the day over at UTC midnight. The one deliberate exception is the streak-gap arithmetic in `computeBestStreak`, which parses as UTC on purpose so DST transitions stay exactly 24h apart; it is commented as such.
- Profile row must exist before inserting habits or challenges (FK constraint). Always chain: `pushProfile → then → pushHabit/pushChallenge`.
- `isHydrating` starts `true` and is only set `false` inside `hydrateFromRemote` or `clearUserData`. Never set it elsewhere.
- Debug actions (`debugMarkChallengeDay`, `debugFillChallenge`, `debugResetChallenge`, `debugAddHabitLog`) exist for manual testing; do not remove them.

## Known issues / open bugs

- **`.env.example` cannot exist yet** — `.gitignore` broadens `.env` to `.env*`, so the template the README tells a new contributor to copy is untracked and effectively forbidden. Three places assume it exists (this file, the README setup step, and the hook allowlist in `block-secret-writes.mjs`). Fix is one line: add `!.env.example` to `.gitignore` and commit the template.
- **Two guardrail layers disagree about `.env.example`** — `block-secret-writes.mjs` allowlists the template, but the coarse `permissions.deny` entry in `.claude/settings.json` matches `.env.*` and blocks it. Permission rules have no negation, so the fix is to narrow the deny to `.env` alone and let the hook handle the variants.
- **Rate limiting is not atomic** — the quota is counted before the OpenRouter call and the ledger row is written after, so N concurrent requests all observe the same count and all proceed. The per-hour ceiling therefore multiplies by the caller's concurrency. Closing it needs a `security definer` function that reserves a slot and returns nothing when the quota is spent.
- **No retry on failed sync** — pushes are fire-and-forget (see the local-first pattern above). A push that fails while offline is lost, and the next `hydrateFromRemote` overwrites local state with remote, so the work disappears silently. Acceptable for single-device use; the fix is an outbox of pending mutations with retry and per-row last-write-wins timestamps.

## Recently fixed (keep the regression tests green)

- **Day boundaries were UTC, not local** — date keys came from `toISOString().split('T')[0]`, rolling the day at UTC midnight (5am for a user at UTC+5). Now centralised in `src/date.ts`; covered by `test/date.test.ts` and the CI timezone matrix.
- **Password reset was unreachable** — `reset-password.tsx` and `forgot-password.tsx` were not registered in `app/auth/_layout.tsx`, `forgot-password` redirected to the app root instead of the reset screen, `setPasswordRecovery` did not exist on the store, and nothing linked to the flow from sign-in. All fixed together; covered by `e2e/password-reset.spec.ts` and the `passwordRecovery` store tests.
- **Completion counted rows, not days** — `countCompletedDays` in `src/ai.ts` counted log rows, so two rows for the same date double-counted and completion could exceed 100%. Now de-duped by date, matching `computeStreak`.
- **AI insights grew without bound** — the de-dupe filter in `fetchAIInsight` used `||`, so refetching a type kept every earlier insight of that type instead of replacing it.

## Security notes

- **Rate limiting on the AI endpoint** — `supabase/functions/ai-insights/` allows `MAX_INSIGHTS_PER_HOUR` (10) insights per user per hour, counted from `ai_insights` rows in the last hour and rejected with 429. The check runs *before* the paid OpenRouter call and fails closed (503) if the count query itself errors. Raising the cap raises the cost ceiling per user.
- **Prompt injection surface** — `habitStats[].name` and `userName` are user-controlled and interpolated into the OpenRouter prompt. They pass through `sanitizeText()` (strips newlines and `<>{}[]\``, collapses whitespace, caps at 40 chars); numbers are clamped via `sanitizeNumber()`; the habit list is capped at 20 entries; and the prompt carries an explicit `INJECTION_GUARD` telling the model the block is data, not instructions. Keep all four layers — sanitisation alone is not a guarantee.
- **`handle_new_user` is SECURITY DEFINER** — the trigger function in `schema.sql` runs with elevated privileges. Keep it minimal (only the `INSERT INTO profiles` statement). Do not expand it.
- **`getSession()` pre-flight** — `src/ai.ts` uses `getSession()` (reads local storage) as a pre-flight check before calling the Edge Function. The Edge Function independently validates via `getUser()`, so this is safe, but the client check is weaker than `getUser()`.

## Screenshots

App screenshots (web build, 390 px wide) are in `screenshots/`. They are committed to the repo for use in `README.md`. Regenerate them by running `npm run web` and using the browser automation workflow.
