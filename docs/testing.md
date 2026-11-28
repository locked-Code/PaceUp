# Testing & verification

PaceUp is verified at four layers: static types, unit tests, end-to-end browser
tests, and a production build. Nothing in this document claims coverage that was
not actually executed — the tables below are transcribed from real runs.

## How to run everything

```bash
npm run typecheck      # tsc --noEmit
npm test               # vitest run (unit)
npm run lint           # next lint
npm run build          # next build (production compilation)
npm run test:e2e       # Playwright, boots its own server on :3100
```

The Playwright run is self-contained: `tests/e2e/prepare-e2e.ts` wipes the
isolated `.data-e2e` directory and seeds it (including the bootstrap admin)
**before** the Next.js dev server starts, so the server loads the seeded store.
`globalSetup` (`tests/e2e/warmup.setup.ts`) then warms every route to absorb
Next.js dev cold-compile time.

### Requirements for E2E

- Port `3100` free.
- `ENABLE_DEMO_PAYMENTS=true` (set by the Playwright config only). This enables
  the sandbox provider page used by `billing-polls.spec.ts`; it is never on in
  production defaults.
- `REGISTER_RATE_LIMIT=100` (set by the Playwright config only) so one suite run
  can register the many test accounts from a single IP. The production default
  remains 6 sign-ups per hour per IP.
- `GEMINI_API_KEY` is forced empty for the run: tests assert the honest
  "not configured" state and never call a real model provider.
- No Resend/Twilio keys in the environment: the suite reads the dev OTP the app
  exposes in `sessionStorage` when no SMS provider is configured.

### Screenshots for the docs

```bash
npx playwright test --project=docs
```

Writes `docs/screenshots/*.png` (landing, pricing, dashboard, project overview,
project plan, calendar, billing, AI studio, admin overview, admin pricing) using
the real app against the seed data.

## Static checks

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (strict) | `npx tsc --noEmit` | PASS — no errors |
| ESLint | `npm run lint` | PASS — no errors; two advisory warnings (see below) |
| Production build | `npm run build` | PASS — compiled in 44s, 40 routes generated |

The two lint warnings are intentional and accepted: an `exhaustive-deps`
notice in `src/components/app/task-detail.tsx` around the dialog reset effect,
and `@next/next/no-img-element` for the `<picture>`-style ideal-size preview in
`src/components/app/product-preview.tsx` (a documentation illustration, not an
app-critical image). Neither is a build blocker.

## Unit tests (Vitest)

38 tests across 6 files, all passing.

| File | Covers |
| --- | --- |
| `tests/unit/pricing.test.ts` | Fee-aware pricing engine: provider fee absorption, 60% margin floor, currency rounding |
| `tests/unit/permissions.test.ts` | Role → capability matrix, escalation rules |
| `tests/unit/scheduling.test.ts` | Task date validation against project/batch windows, overlap detection |
| `tests/unit/validators.test.ts` | Zod schemas (project, task, invitation, review) |
| `tests/unit/accents.test.ts` | Accent palette definitions and contrast pairing |
| `tests/unit/rate-limit.test.ts` | Sliding-window limiter |

## End-to-end tests (Playwright)

44 tests across 8 spec files, run single-worker against a real dev server with a
seeded JSON store and a sandbox payment provider.

**Last verified run:** `chromium` project **44 passed** in ~17 minutes; `mobile`
project **2 passed** (Pixel 7 viewport, Chromium engine); `docs` project **2
passed** producing 11 screenshots. Full-suite runtime is dominated by Next.js dev
cold-compilation of `"use server"` actions, which `tests/e2e/warmup.setup.ts`
mitigates but cannot fully pre-compile.

| Spec | Workflows |
| --- | --- |
| `auth.spec.ts` | Landing, protected-route redirect, terms-gated registration, phone OTP verification, onboarding, sign-out/sign-in, wrong password, password-reset request + invalid token |
| `project.spec.ts` | Draft → explicit activation, phase/batch/task creation, submit-for-review, self-approval blocked, calendar views + premium Gantt lock, free-plan poll gating, activity log |
| `billing-polls.spec.ts` | Sandbox checkout → verified webhook path → server-side entitlement activation, premium poll create/vote/close |
| `members-review.spec.ts` | Invitation of a second user, acceptance, reviewer queue approval, approved-task lock, owner queue empty |
| `files-settings.spec.ts` | File upload to local storage, delete, profile save, theme/accent persistence, password rotation, data export download, typed-confirm account deletion |
| `admin.spec.ts` | Member blocked from `/app/admin`, overview, promote/demote super admin, suspend/restore, pricing manager save, platform settings save, audit log |
| `workspace.spec.ts` | Global search, notifications, project chat, global calendar views, messages, AI honest "not configured" banner, portfolio/pricing |
| `mobile.spec.ts` | Landing → sign-in and registration usable on a Pixel 7 viewport (Chromium engine — WebKit is not installed on the build machine, so this is a layout smoke test, not a Safari-engine test) |