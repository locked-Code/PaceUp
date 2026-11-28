# PaceUp — Plan Smart. Move Forward.

PaceUp is an international project-management, collaboration and productivity SaaS: strict three-level planning (phase → batch → task), a review pipeline that never approves work automatically, realtime chat, role-aware dashboards, a fee-aware pricing engine, provider-independent payments, server-side AI assistance, portfolios with private share links, and a Super Admin console with audit logging.

Built with **Next.js 15 App Router · React 19 · TypeScript (strict) · Tailwind CSS · Radix UI · Firebase (Auth + Firestore) · Cloudinary · Gemini · Sonner**.

![PaceUp](public/paceup-logo.png)

## Screenshots

Captured from the real app by `tests/e2e/docs.screenshots.ts` (see [docs/screenshots](docs/screenshots)):

| | |
| --- | --- |
| ![Landing page](docs/screenshots/01-landing.png) | ![Brand dashboard](docs/screenshots/04-dashboard.png) |
| ![Project overview](docs/screenshots/05-project-overview.png) | ![Project plan](docs/screenshots/06-project-plan.png) |
| ![Calendar](docs/screenshots/07-calendar.png) | ![Billing](docs/screenshots/08-billing.png) |
| ![AI studio](docs/screenshots/09-ai-studio.png) | ![Super admin console](docs/screenshots/10-admin-overview.png) |

---

## What works out of the box (no external accounts)

| Area | Local behaviour |
| --- | --- |
| Database | JSON document store in `.data/db.json` (server-only). The Firestore driver is implemented for production (`PACEUP_BACKEND=firestore`). |
| Auth | Email + password, JWT session cookie, phone verification with a **development OTP** shown in the UI (stored hashed server-side, hashed codes only), onboarding, password reset via the **dev mailbox**. |
| Payments | **Sandbox provider** (`ENABLE_DEMO_PAYMENTS=true`, development only). It simulates checkout but drives the *same* server-side activation pipeline as a verified webhook — entitlements are never granted from a browser success screen. |
| Uploads | **Local disk driver** behind an authorization-checked download route. Cloudinary signed uploads activate automatically when credentials are present. |
| Email / SMS | Messages and OTPs are written to the local dev mailbox at **`/dev/mail`** (development only) and logged to the server console. |
| AI | The AI studio renders an explicit “Gemini is not configured” banner until `GEMINI_API_KEY` is set. No fake AI output is produced. |

Everything above is disabled or switches to its real provider as soon as the corresponding environment variables are set.

## Quick start

```bash
npm install
cp .env.example .env.local        # on Windows: copy .env.example .env.local
# set AUTH_SECRET (32+ random bytes) and, for local payments demos, ENABLE_DEMO_PAYMENTS=true
npm run db:seed                   # seeds plans, storage packages, platform settings
npm run dev                       # http://localhost:3000
```

Register through the UI — the first account can be promoted to Super Admin with the seed helper:

```bash
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='a-strong-password' npm run db:seed
```

The seeder refuses to run with `NODE_ENV=production` and never creates fake users, payments or analytics.

### Useful development aids

- **Dev OTP** — after submitting your phone number, the one-time code is displayed in an amber panel (development only).
- **Dev mailbox** — `/dev/mail` lists transactional emails (verification, password reset) in development.
- **Sandbox checkout** — with `ENABLE_DEMO_PAYMENTS=true`, choosing a plan opens `/app/billing/sandbox/<paymentId>`, which confirms the payment through the server activation pipeline.

## Scripts

```bash
npm run dev          # Next.js dev server
npm run build        # production build
npm start            # production server
npm run typecheck    # tsc --noEmit
npm run lint         # next lint
npm test             # Vitest unit suite
npm run test:e2e     # Playwright end-to-end suite (starts its own server on :3100)
npm run db:seed      # seed platform defaults (+ optional bootstrap admin)
npm run db:reset     # wipe local data (development only)
```

## Project structure

```
src/
  app/
    (marketing)/           # landing, pricing, legal, contact
    (auth)/                # register, login, verify-phone, verify-email, onboarding, reset password
    app/(app)/             # authenticated workspace: dashboard, projects, tasks, calendar,
                           # messages, notifications, files & storage, AI, portfolio, billing,
                           # invitations, settings, admin/*
    api/                   # realtime SSE, account export, resource download, payment webhook
    p/[token]/             # public portfolio share view (unauthenticated)
    dev/mail/              # development mailbox (never enabled in production)
  components/
    app/                   # workspace feature views (client components)
    ui/                    # design-system primitives (Radix + Tailwind)
    marketing/, brand/, auth/, providers/
  lib/
    db/                    # DataStore abstraction: local JSON driver + Firestore (Admin SDK) driver
    auth/                  # JWT sessions, password hashing, email tokens, Firebase client
    permissions.ts         # single source of truth for role/capability checks (server-enforced)
    pricing.ts             # fee-aware margin pricing engine
    scheduling.ts          # date-window and conflict validation
    validators.ts          # Zod schemas shared by all server actions
  server/
    actions/               # "use server" mutations (auth, projects, billing, admin, AI, …)
    services/              # business logic and query composition
    entitlements.ts        # plan/storage entitlements resolved on the server
    access.ts              # project-membership authorization
scripts/                   # seed and reset utilities
tests/unit/                # Vitest suites
tests/e2e/                 # Playwright workflows
docs/                      # architecture, testing report, limitations
firestore.rules            # deny-by-default rules
firestore.indexes.json     # composite indexes for production
```

## Security model (short version)

- Sessions are signed JWTs in `httpOnly` cookies; password hashes are bcrypt.
- Every mutation is a server action that re-derives the user from the session and re-checks capabilities server-side (`src/lib/permissions.ts`, `src/server/access.ts`). Frontend gating is only cosmetic.
- Entitlements (Premium features, AI quota, storage quota) are computed server-side from subscriptions and payments. A browser page cannot grant an entitlement.
- Webhooks are verified with the provider secret, deduplicated by provider event id, and reconciled against the payment record.
- Firestore rules deny **all** client SDK access. All data access uses the Admin SDK on the server; role checks happen before every query.
- Security headers and a CSP are configured in `next.config.ts`.
- AI output is advisory only: there is no automatic suspension, punishment or review decision based on an AI assessment.

See [docs/architecture.md](docs/architecture.md) for diagrams and [docs/testing.md](docs/testing.md) for the honest test report. Known gaps and external-account dependencies are listed in [docs/known-limitations.md](docs/known-limitations.md).