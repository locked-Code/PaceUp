# PaceUp — Plan Smart. Move Forward.

PaceUp is an international project-management, collaboration and productivity SaaS: strict three-level planning (phase → batch → task), a review pipeline that never approves work automatically, realtime chat, decision threads, sub-teams and a drag-and-drop org chart, time-bound assistant delegation, QR-code project joining, five owner-switchable methodologies, a collaborative planning canvas, insights analytics, a fee-aware pricing engine, provider-independent payments, server-side AI assistance, portfolios with private share links, and a Super Admin console with audit logging. Plans are cumulative (Free → Pro → Premium → Max → Crown) and every gate is enforced on the server.

Built with **Next.js 15 App Router · React 19 · TypeScript (strict) · Tailwind CSS · Radix UI · Firebase (Auth + Firestore) · Cloudflare R2 · Gemini · Sonner**, plus self-hosted `qrcode`, `jsQR` and `libphonenumber-js` for QR joining and phone validation.

![PaceUp](public/brand/paceup-logo.png)

## What works without external accounts

| Area | Local behaviour |
| --- | --- |
| Database | JSON document store in `.data/db.json` (server-only). The Firestore driver is used in production (`PACEUP_BACKEND=firestore`). |
| Auth | Email + password, JWT session cookie, phone verification with a development OTP, onboarding, password reset via the dev mailbox. |
| Payments | Sandbox provider (`ENABLE_DEMO_PAYMENTS=true`, development only). It drives the same server-side activation pipeline as a verified webhook — entitlements are never granted from a browser success screen. |
| Uploads | Local disk driver behind an authorization-checked download route. Cloudflare R2 presigned uploads/downloads activate automatically when its credentials are present. Firebase Storage is not used. |
| Email / SMS | Messages and OTPs are written to the local dev mailbox at `/dev/mail` (development only) and logged to the server console. |
| AI | The AI studio shows an explicit “Gemini is not configured” banner until `GEMINI_API_KEY` is set. No fake AI output is produced. |
| QR join | QR SVGs are generated locally by `qrcode`; the in-app scanner uses `jsQR`. Joining requires an active project and a valid, unrotated token. |
| Themes | 5 appearance modes, 20 accents, density and reduced motion per user. |

Every integration switches to its real provider as soon as the corresponding environment variables are set.

## Quick start

```bash
npm install
cp .env.example .env.local        # on Windows: copy .env.example .env.local
# set AUTH_SECRET (32+ random bytes)
npm run db:seed                   # seeds plans, storage packages, platform settings
npm run dev                       # http://localhost:3000
```

Register through the UI. Promote your own account to Super Admin after registering:

```bash
npm run admin:grant -- you@example.com
```

The seeder never creates fake users, payments or analytics. With `NODE_ENV=production` it only runs when `SEED_ALLOW_PRODUCTION=true`; on the Firestore backend it seeds platform defaults only.

### Development aids

- **Dev OTP** — after submitting your phone number, the one-time code is shown in an amber panel (development only).
- **Dev mailbox** — `/dev/mail` lists transactional emails (verification, password reset) in development.
- **Sandbox checkout** — with `ENABLE_DEMO_PAYMENTS=true`, choosing a plan opens `/app/billing/sandbox/<paymentId>`, which confirms the payment through the server activation pipeline.
- **`TEST_UNLOCK_ALL=true`** — development/testing only: unlocks every premium feature and raises all limits **without creating any payment or subscription record**. A banner marks the app as test mode. Never enable it in production.

## Scripts

```bash
npm run dev          # Next.js dev server
npm run build        # production build
npm start            # production server
npm run typecheck    # tsc --noEmit
npm run lint         # next lint
npm run db:seed      # seed platform defaults (+ optional bootstrap admin)
npm run db:reset     # wipe local data (development only)
npm run admin:grant  # promote an existing registered account to Super Admin
```

`scripts/_r2check.ts` is a small diagnostic for verifying R2 credentials from a terminal.

## Project structure

```
src/
  app/
    (marketing)/           # landing, pricing, legal, contact
    (auth)/                # register, login, verify-email, onboarding, reset password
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
scripts/                   # seed, reset and admin utilities
firestore.rules            # deny-by-default rules
firestore.indexes.json     # composite indexes for production
```

## Security model (short version)

- Sessions are signed JWTs in `httpOnly` cookies; password hashes are bcrypt.
- Every mutation is a server action that re-derives the user from the session and re-checks capabilities server-side (`src/lib/permissions.ts`, `src/server/access.ts`). Frontend gating is only cosmetic.
- Entitlements (premium features, AI quota, storage quota) are computed server-side from subscriptions and payments. A browser page cannot grant an entitlement.
- Webhooks are verified with the provider secret, deduplicated by provider event id, and reconciled against the payment record.
- Firestore rules deny **all** client SDK access. All data access uses the Admin SDK on the server; role checks happen before every query.
- Security headers and a CSP are configured in `next.config.ts`.
- AI output is advisory only: there is no automatic suspension, punishment or review decision based on an AI assessment.
