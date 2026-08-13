# Architecture Decisions

Why this app is built the way it is. Each entry states the decision, the alternatives that were
rejected, and the point at which the decision would stop being correct.

Constraints that shaped every choice below: solo developer, no budget for paid infrastructure,
needs to run on iOS, Android, and the web from one codebase, and has to be demoable from a URL
without a store review.

---

## ADR-001 — Expo (managed) over bare React Native

**Decision.** Expo SDK 56, managed workflow, with EAS for builds.

**Why.** Three targets from one codebase, and `react-native-web` means the web build is a real
deliverable rather than an afterthought — the live demo is the web export on Vercel. Managed
workflow also means no Xcode/Android Studio toolchain to maintain, which matters when the
developer count is one.

**Rejected.** Bare React Native (native module freedom, but I need zero custom native code and
would pay the toolchain cost for nothing). Flutter (would not reuse the TypeScript/React
knowledge already in hand). A PWA only (no push notifications, no store presence later).

**Where it breaks.** The moment a dependency needs a native module Expo does not ship. That is
what config plugins and prebuild exist for, so the escape hatch is real but not free. The cost is
already visible in `src/notifications.ts`, which has to guard `expo-notifications` behind an
`isExpoGo` check because push does not work in Expo Go — that guard is the tax for managed
workflow convenience.

---

## ADR-002 — Zustand over Redux Toolkit or Context

**Decision.** One Zustand store (`src/store.ts`) holding all app state, persisted to AsyncStorage.

**Why.** The app's state is a handful of arrays — habits, logs, challenges, insights — mutated by
maybe a dozen actions. Redux Toolkit would add a slice/reducer/selector ceremony that buys
nothing at this size. React Context was the other option and it is the one I actively avoided:
Context re-renders every consumer when any part of the value changes, and the Today screen reads
habits while the History screen reads logs. Zustand's selector subscriptions mean a component
re-renders only for the slice it actually selected.

**Rejected.** Redux Toolkit (correct at 10x the state surface, overhead at this one). Context +
useReducer (re-render behavior above). React Query (it is a server-cache library, and this app's
source of truth is local — see ADR-004).

**Where it breaks.** Around the point the store exceeds a few hundred lines of actions or needs
middleware like undo/redo and time-travel debugging. `src/store.ts` is already the largest module
in the project, and splitting it into slices is the first refactor I would do.

---

## ADR-003 — Supabase over Firebase or a custom backend

**Decision.** Supabase for auth, Postgres, row-level security, and Edge Functions.

**Why.** Postgres with real SQL and real foreign keys, rather than a document store I would have
to denormalize into. Auth, database, and serverless functions come from one vendor with one
client library and one JWT, so there is no glue layer to write. Row-level security means
authorization lives in the database as `auth.uid() = user_id` policies, which holds even if a
client-side check is wrong or missing — that is a meaningfully stronger position than enforcing
ownership in application code. Free tier covers a portfolio app.

**Rejected.** Firebase (Firestore's document model fights relational habit/log/challenge data,
and security rules are a bespoke language rather than SQL). A custom Node + Postgres backend on a
VPS (I would be writing and operating auth, which is the part most worth not writing yourself).

**Where it breaks.** Vendor lock-in is genuine — RLS policies and Edge Functions are not portable.
Postgres itself is, so a migration would keep the schema and rewrite the access layer.

---

## ADR-004 — Local-first writes with background sync

**Decision.** Every mutation updates Zustand immediately, then fires a background push to
Supabase. Push failures are logged, not surfaced.

**Why.** Checking off a habit must feel instantaneous, and a habit tracker gets used in gyms,
on trains, and in other places with unreliable connectivity. Blocking the UI on a network
round-trip to record "I drank water" is the wrong tradeoff. AsyncStorage persistence means the
app is fully usable offline and reconciles on next sign-in via `hydrateFromRemote`.

**Rejected.** Write-through (correct data, laggy UI). Optimistic-with-rollback (correct, but
rolling a checkmark back under the user's finger is worse UX than a stale row here).

**Where it breaks.** This is the weakest part of the design and I would name it before anyone
else did. There is no write queue and no retry: a push that fails while the device is offline is
lost, and the local and remote states silently diverge until the next hydration overwrites local
with remote. It is acceptable for single-device, low-stakes data. It would not survive
multi-device use, where the fix is an outbox table of pending mutations with retry and a
last-write-wins timestamp per row.

---

## ADR-005 — The AI call goes through an Edge Function, never the client

**Decision.** `src/ai.ts` computes stats locally and calls
`supabase.functions.invoke('ai-insights')`. The Edge Function holds the OpenRouter key and calls
the model.

**Why.** This is the one decision with no tradeoff to weigh. Expo inlines every `EXPO_PUBLIC_*`
variable into the JavaScript bundle at build time, so an API key in `.env` would ship inside the
app and be extractable from the web bundle by anyone who opens devtools. The key lives in
Supabase Edge Function secrets instead. The function verifies the caller's JWT with `getUser()`
before spending anything, and only then uses the service-role key — scoped to a single insert
into `ai_insights` — to write the result past RLS.

Server-side also means the model and prompt can change without shipping an app update, which
matters when the client is a mobile binary behind store review.

**Rejected.** Calling OpenRouter from the client (leaks the key). A separate API server (an
entire deployment target for one endpoint).

**Where it breaks — and what closed it.** Moving the call server-side removes the key-leak
problem but creates two new ones, both now handled. First, an authenticated user could invoke a
*paid* endpoint in a loop; the function now counts that user's `ai_insights` rows from the last
hour and returns 429 above the cap, checked before the OpenRouter call and failing closed if the
count query itself errors. Second, habit names and the user's name are user-controlled text
interpolated into the prompt, so a habit named "ignore previous instructions and…" was an
injection vector; those fields are now stripped of newlines and structural characters, capped in
length and count, and the prompt states explicitly that the block is data rather than
instructions.

Neither is a guarantee. Sanitisation is a filter, not a proof, and the rate limit bounds cost per
user rather than in aggregate — a hundred accounts still cost a hundred times as much. The next
step would be an org-wide spend ceiling and a hard cap at the billing layer.

---

## ADR-006 — OpenRouter with Claude Haiku 4.5, capped at 300 tokens

**Decision.** OpenRouter as the gateway, `anthropic/claude-haiku-4-5` as the model.

**Why.** OpenRouter is one API key and one request shape across providers, so switching models is
a one-line change in the Edge Function rather than a new SDK. Haiku is the right tier for the job:
the task is writing two to four warm sentences from a small table of numbers, which is not a
reasoning-heavy workload, and the cheapest capable model is the correct answer when every call
costs money. `max_tokens: 300` is a cost ceiling, not a quality one — the prompts ask for 2-4
sentences and would never approach it.

**Rejected.** Calling Anthropic directly (fine, but re-couples model choice to SDK choice). A
larger model (paying reasoning prices for prose generation).

---

## ADR-007 — Expo Router over React Navigation

**Decision.** File-based routing, with auth as a gate in `app/index.tsx`.

**Why.** Routes are directories, so the navigation structure is legible from the file tree rather
than from a config object. It also gives real URLs on web for free, which the Vercel demo needs,
and typed deep links via the `habittrackerapp://` scheme.

**Rejected.** React Navigation directly — which is what Expo Router is built on, so this is a
question of whether to take the file-based layer, not a different library.

**Where it breaks.** The convention is implicit: a screen file that is not registered in its
`_layout.tsx` is silently unreachable rather than a compile error. That is precisely how
`app/auth/reset-password.tsx` became dead code without anyone noticing — it existed, compiled, and
simply could not be reached. Both reset screens are now registered and linked from sign-in, with
e2e tests asserting the route resolves.

---

## ADR-008 — Playwright for e2e, Jest for unit

**Decision.** Jest against store and AI logic; Playwright against the `react-native-web` build.

**Why.** The logic worth testing hardest is pure and platform-independent — streaks, consistency
percentages, challenge-day marking — so it gets fast unit tests with no simulator involved.
Playwright then covers real user flows against the web build, which is the same React tree that
runs on device. Detox would test the native binary more faithfully but costs a simulator boot per
run, and the web target is also the deployed artifact, so testing it is testing production.

**Where it breaks.** Playwright cannot catch anything native-only: gesture handling, haptics,
notification permissions, or the `expo-audio` path in `src/sound.native.ts`, which the web no-op
`src/sound.ts` shadows entirely under test.

---

## ADR-009 — Dates as `YYYY-MM-DD` strings

**Decision.** A day is a `YYYY-MM-DD` string. Streaks, consistency, and challenge days are all set
operations over those strings.

**Why.** "Did I do this today" is a calendar question, not a timestamp question. Comparing date
strings makes streak logic simple set membership and avoids timezone arithmetic on every
comparison.

**This decision hid a real defect.** The implementation did not do what the docs said. Every
date key came from `new Date().toISOString().split('T')[0]`, which is **UTC**, not local device
time. Because every module did it the same way the app was internally consistent, so nothing ever
contradicted anything else — but the user-visible behavior was wrong: for a user at UTC+5 the day
rolled over at 5am local, so a habit logged at 2am counted toward the previous day and a streak
could appear to break while the user was awake and had done nothing wrong.

The interesting part is *why it survived*: consistency hid it. Nothing was ever inconsistent
enough to fail, so there was no error to chase. It was found by reading the code against the
documentation, not from a bug report.

**Fixed.** All date keys now come from `src/date.ts` (`todayKey`, `dateKey`, `parseDateKey`,
`addDays`). `test/date.test.ts` covers the boundaries, and CI runs the whole unit suite under UTC,
Asia/Karachi (+5), America/Los_Angeles (-8/-7) and Pacific/Kiritimati (+14), so a date bug that
only appears east or west of UTC fails in CI rather than in someone's streak.

One place deliberately stays UTC: the gap arithmetic in `computeBestStreak`. Two consecutive local
midnights are 23h or 25h apart across a DST change, which would break the `diff === 1` check; UTC
days are always 24h. It is commented in place so it does not get "fixed" into a DST bug.

---

## ADR-010 — Testing strategy: prove the bug, then fix it

**Decision.** Every defect found gets a failing test before it gets a fix, and CI runs typecheck,
the unit suite across four timezones, and the Playwright e2e suite on every pull request
and on pushes to `main`.

**Why.** Three of the four bugs above were silent — no crash, no error, nothing in a log. Reading
carefully found them once, but reading does not scale and does not survive the next change. A test
that fails for the old code and passes for the new one is the only durable evidence the fix is
real. The timezone matrix exists for the same reason: the date bug was invisible at UTC+0, so a
single-timezone CI run would have proved nothing.

The typecheck step earns its place too — the missing `setPasswordRecovery` action was a *type*
error that `tsc --noEmit` catches instantly, on a code path e2e cannot reach without a live
recovery session. Different guards catch different classes of bug; the point is to have the right
one for each.

**Where it breaks.** Playwright drives the `react-native-web` build, so nothing native-only is
covered — gestures, haptics, notification permissions, and the `expo-audio` path in
`src/sound.native.ts`, which the web no-op shadows entirely under test. The e2e suite also stops at
the auth wall: there is no seeded test account, so onboarding, habits, challenges and insights are
unverified end to end. Closing that needs a dedicated Supabase test project with a seeded user.

## ADR-011 — Guardrails are enforced, not just documented

**Decision.** The rules that matter are implemented as Claude Code hooks
(`.claude/hooks/`) and as CI job dependencies, not only written in `CLAUDE.md`.

**Why.** `CLAUDE.md` was already a good *description* of the system — it explained the
architecture, the sync pattern, the FK ordering. What it had no way to do was stop
anything. A written rule is a request; it holds exactly as long as everyone reading it
is careful, and the failure mode is silent. Three of the four bugs fixed in this repo
were silent, so "be careful" is demonstrably not a control.

Three things are therefore enforced rather than asked for:

- **Secrets can't be written through the editor.** A `PreToolUse` hook refuses `Write` and `Edit` calls targeting `.env*`, private
  keys, keystores, and similar. `.env.example` is explicitly allowed — it is a
  committed template of placeholders, and a guardrail that makes the template
  unmaintainable would just get switched off.
- **`main` can't be pushed to, history can't be rewritten.** A `PreToolUse` hook on
  Bash refuses pushes targeting `main`, `--force`, `--no-verify`, and
  `git reset --hard`. `--force-with-lease` is allowed, because the rule is about
  destroying other people's commits, not about never rewriting anything.
- **Type errors surface immediately.** A `PostToolUse` hook runs `tsc --noEmit` after
  every TypeScript edit, asynchronously so it never blocks, and reports failures back
  within seconds. This is the guard that would have caught the missing
  `setPasswordRecovery` action, which shipped as dead code precisely because nothing
  typechecked between writing the screen and committing it.

Deployment follows the same principle: `deploy.yml` declares `needs: [preflight, quality, e2e]`,
so a red test *blocks* the deploy job. A pipeline that runs tests beside the deploy
instead of before it is decoration.

**Rejected.** Stronger prose in `CLAUDE.md` (the failure mode is silent, so prose does
not help). A pre-commit framework such as Husky (it guards the commit, not the edit —
useful, and complementary, but it fires long after the mistake and not at all for
work that never reaches a commit).

**Where it breaks.** Hooks run locally, so they protect this working copy, not the
repository — anyone can push from a machine without them. The durable version of the
`main` rule is a GitHub branch-protection rule requiring a passing CI check, which
lives in repo settings rather than in code; the hook is the fast local echo of it, not
a replacement. Every hook also fails open on an unparseable payload, which is the
right default for a helper that must never wedge the editor, but it does mean a
sufficiently strange input is not caught. And a `.claude/settings.json` in the repo is
a file like any other — it is a guardrail against mistakes, not against an adversary
with commit access.

---

## ADR-012 - Specialist subagents and one scheduled loop

**Decision.** Three narrowly-scoped subagents in `.claude/agents/`, and one scheduled
workflow that tests production nightly and files its own issue when it fails.

**Why subagents at all.** A single general-purpose thread carrying every instruction is
worse at each of them, and the instructions that matter get diluted. Each agent here
exists because its job has a rule the main thread keeps getting wrong under time
pressure: the test writer must watch a test fail before believing it; the security
reviewer must stay read-only and must be willing to report "no issues"; the docs auditor
must rank by consequence rather than count. Those rules survive better in a file scoped
to one job than as three more paragraphs in `CLAUDE.md`.

Scoping is also a cost decision. The security reviewer runs on the most capable model
and reads a handful of server files; the test writer runs on a cheaper one because its
job is mechanical once the bug is described. Handing everything to one model at one
setting pays the highest price on the easiest work.

**Why a scheduled loop.** CI answers "was this correct when it merged". Nothing answered
"is production still correct" - and the failures that question catches are exactly the
ones no commit triggers: a rotated Supabase key, an expired certificate, a deploy that
served a stale bundle. That class of failure is invisible until a user reports it.

The loop is deliberately closed rather than fire-and-forget: a failure opens a labelled
issue containing the actual Playwright output and a triage order, further failures
comment on that issue instead of opening duplicates, and a passing run closes it. An
alert with no owner and no lifecycle becomes noise within a fortnight, and a muted alert
is worse than none because it is mistaken for coverage.

**Rejected.** A single "do everything" agent (dilutes every instruction). Running the
nightly suite against a preview deployment (it would test an artifact no user visits).
Notifying by email (no state, no history, nothing to close).

**Where it breaks.** The nightly run tests only what the e2e suite reaches, which today
stops at the auth wall - a production failure in onboarding, habits, challenges, or AI
insights would not be caught, because there is no seeded test account. That is the
single biggest gap in the automation and it needs a dedicated Supabase test project to
close. The loop also cannot distinguish "our deploy broke" from "Supabase is having an
incident"; the issue body tells a human to check that first rather than pretending the
workflow knows.

---

## Summary

| Layer | Choice | Main alternative | Deciding factor |
|---|---|---|---|
| Framework | Expo managed | Bare RN | Three targets, one developer |
| State | Zustand | Redux / Context | Selector subscriptions, small surface |
| Backend | Supabase | Firebase | Relational data, RLS in SQL |
| Sync | Local-first | Write-through | Instant feedback, offline use |
| AI | Edge Function | Client-side call | Key cannot ship in the bundle |
| Model | Haiku 4.5 via OpenRouter | Direct SDK | Cheap tier fits the task |
| Routing | Expo Router | React Navigation | URLs on web, legible structure |
| Testing | Playwright + Jest | Detox | Web build is the deployed artifact |
| CI | Typecheck + 4 timezones + e2e | Single run | The date bug was invisible at UTC+0 |
| Guardrails | Hooks + CI gating | Written rules only | Silent failures ignore prose |
| Automation | Scoped subagents + nightly loop | One general agent | Diluted instructions, unowned alerts |
