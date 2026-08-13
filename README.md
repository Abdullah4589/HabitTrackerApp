# HabitTrackerApp

A mobile-first habit tracking app built with Expo SDK 56 and React Native. Track daily habits, build streaks, complete challenges, and get personalized AI coaching — all backed by Supabase with cloud sync.

**Live:** [habit-tracker-app-dusky-psi.vercel.app](https://habit-tracker-app-dusky-psi.vercel.app) · iOS, Android and web from one codebase

[![CI](https://github.com/Abdullah4589/HabitTrackerApp/actions/workflows/ci.yml/badge.svg)](https://github.com/Abdullah4589/HabitTrackerApp/actions/workflows/ci.yml)
[![Nightly e2e](https://github.com/Abdullah4589/HabitTrackerApp/actions/workflows/nightly-e2e.yml/badge.svg)](https://github.com/Abdullah4589/HabitTrackerApp/actions/workflows/nightly-e2e.yml)

## How this is built and kept working

The app is the visible half. The other half is how it gets shipped and how anyone knows it still works this morning.

**Tested.** 83 unit tests over the store, AI stat computation and date helpers — two of which use `test.failing` to pin an open bug, so they turn red the day someone fixes it — plus 24 Playwright end-to-end specs against the real web build. CI runs the unit suite under four timezones — UTC, +5, −8 and +14 — because the worst bug found in this project was invisible at UTC+0.

**Verified in production, not just in CI.** A nightly workflow runs the full e2e suite against the deployed site. CI proves the code was correct when it merged; that run proves production is still correct now, which is a different question and catches rotated credentials, a bad deploy, or an upstream change. A failure opens a GitHub issue with the Playwright output and a triage order; a later passing run closes it.

**Guarded, not just documented.** Project rules are enforced rather than written down: hooks refuse writes to `.env` and private keys, refuse pushes to `main` and history rewrites, and typecheck after every TypeScript edit. The hooks have their own test suite — 20 cases asserting both that dangerous input is refused and that ordinary work is not. `main` is protected and deploys are gated on the full suite passing.

**Decisions are written down.** Every significant choice — Expo, Zustand, Supabase, local-first sync, the AI Edge Function — is recorded in [docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md) with the alternatives that were rejected and the point at which the decision stops being correct.

**Known gaps are stated, not hidden.** Three limitations are documented with reasoning rather than quietly left out: there is no retry on failed sync, the e2e suite stops at the auth wall, and the AI rate limit is per-user rather than aggregate. See the open issues in [CLAUDE.md](CLAUDE.md).

### Bugs found by auditing this codebase against its own documentation

All four shipped silently — nothing crashed, nothing was logged, nothing looked wrong.

| Bug | User-visible effect |
|---|---|
| Day boundaries computed in UTC, not local time | The day rolled over at 5am for a user at UTC+5; a habit logged at 2am counted toward the previous day and could appear to break a streak |
| Completions counted log rows, not distinct dates | Two rows for one day double-counted, so completion could exceed 100% |
| Insight de-duplication used `\|\|` instead of dropping the type | The insight list grew without bound instead of replacing per type |
| Password reset unreachable | Four separate faults — unregistered routes, a redirect to the app root, a missing store action, and no link from sign-in |

Each fix ships with a test that fails on the old code. CI then caught a fifth on its first run — UTC-derived fixtures in the test suite itself.

## Screenshots

| Sign In | Sign Up | Today |
|:---:|:---:|:---:|
| ![Sign In](screenshots/sign_in.png) | ![Sign Up](screenshots/sign_up.png) | ![Today](screenshots/today.png) |

| History | Challenges | Add Habit |
|:---:|:---:|:---:|
| ![History](screenshots/history.png) | ![Challenges](screenshots/challenges.png) | ![Add Habit](screenshots/habit_modal.png) |

## Features

- **Create habits** — choose an icon, color, and set a daily or volume-based target
- **Track daily** — log habits with a tap; volume habits count up to their target
- **Streaks & history** — current and best streaks, weekly consistency grid
- **Challenges** — complete a 3-day kickstart challenge at onboarding; create custom challenges
- **AI coaching** — personalized nudges, weekly and monthly summaries powered by Claude Haiku via OpenRouter
- **Reminders** — per-habit push notifications at user-specified times
- **Celebration animations** — particle burst and sound effects on habit completion
- **Cloud sync** — all data synced to Supabase; local-first with optimistic updates

## Tech stack

| Layer | Library |
|---|---|
| Framework | Expo SDK 56 / React Native 0.85.3 |
| Navigation | Expo Router v3 (file-based) |
| State | Zustand v5 (persisted via AsyncStorage) |
| Backend | Supabase (PostgreSQL + Auth + Edge Functions) |
| AI | Claude Haiku 4.5 via OpenRouter (Supabase Edge Function) |
| Animations | React Native Reanimated 4 |
| Audio | expo-audio |
| Notifications | expo-notifications |

Why each of these was chosen, what was rejected, and where each decision stops being correct:
[docs/ARCHITECTURE_DECISIONS.md](docs/ARCHITECTURE_DECISIONS.md).

## Getting started

### 1. Clone and install

```bash
npm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in your Supabase project values:

```bash
cp .env.example .env
```

```
EXPO_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here
```

### 3. Set up the database

Run `supabase/schema.sql` in the Supabase SQL Editor (Dashboard → SQL Editor → New query). This creates all tables, RLS policies, and the auto-profile trigger.

### 4. Configure AI coaching (optional)

The AI coaching feature requires an OpenRouter API key stored as a Supabase Edge Function secret:

```
Dashboard → Edge Functions → Manage secrets → Add OPENROUTER_API_KEY
```

Deploy the Edge Function:

```bash
supabase functions deploy ai-insights
```

### 5. Run the app

```bash
npm start        # Expo Go (notifications/audio disabled in Go)
npm run android  # Android emulator or device
npm run ios      # iOS simulator or device
npm run web      # Browser (http://localhost:8081)
```

> Push notifications and audio require a development build — they do not work in Expo Go.

## Project structure

```
app/                    # Expo Router screens
  _layout.tsx           # Root stack + Supabase auth listener
  index.tsx             # Entry redirect (auth → onboarding → tabs)
  onboarding.tsx        # 5-step onboarding flow
  habit-modal.tsx       # Add/edit habit bottom sheet
  auth/
    index.tsx           # Sign in
    sign-up.tsx         # Sign up
    forgot-password.tsx # Password reset request
    reset-password.tsx  # Set a new password after following the emailed link
  (tabs)/               # Main tab navigator
    index.tsx           # Today — daily habit logging
    history.tsx         # Streaks, consistency chart, AI reflections
    challenges.tsx      # Challenge tracking and rewards

src/
  store.ts              # Zustand store — all state, actions, selectors
  sync.ts               # Supabase push/pull helpers (local-first)
  ai.ts                 # AI insight stat computation + Edge Function call
  supabase.ts           # Supabase JS client
  types.ts              # Shared TypeScript types
  theme.ts              # Colors, spacing, and radius tokens
  date.ts               # Local-time date keys — the one source for "what day is it"
  notifications.ts      # Push notification scheduling
  sound.ts              # Web audio no-op
  sound.native.ts       # Native audio (expo-audio)

supabase/
  schema.sql            # Full database schema with RLS policies
  functions/
    ai-insights/        # Deno Edge Function — calls OpenRouter, saves to DB

test/                   # Jest — store, AI stats, date helpers
e2e/                    # Playwright — auth routing and password reset
.github/workflows/      # CI, gated deploy, nightly production e2e
.claude/
  hooks/                # Guardrails: secrets, git safety, typecheck (with tests)
  agents/               # Scoped subagents for tests, security, docs drift
```

## Architecture highlights

- **Local-first sync** — every mutation updates Zustand immediately (optimistic), then fire-and-forgets a background push to Supabase. Users never wait for the network.
- **RLS everywhere** — all 5 Supabase tables have Row Level Security with `WITH CHECK` clauses. No data is ever readable or writable by another user.
- **Auth gating** — `isHydrating` prevents premature routing on cold start. The root index waits for `onAuthStateChange` to fire before redirecting.
- **FK-safe onboarding** — `completeOnboarding` chains `pushProfile → pushHabit + pushChallenge` (never concurrent) to satisfy the `profiles` FK constraint.
- **AI on the server** — the OpenRouter API key and Supabase service role key never leave the Edge Function. The client sends only habit stats (no raw logs).
