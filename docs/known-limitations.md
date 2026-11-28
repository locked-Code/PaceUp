# Known limitations and external dependencies

PaceUp is a complete, runnable application on the local JSON backend with a development OTP flow, a dev mailbox and a sandbox payment provider. Several production integrations are implemented in code but **require external accounts and have not been exercised against live services in this environment**. This page is deliberately explicit so nothing is overstated.

## External accounts required for production

| Capability | Code status | What is required | Verified here? |
| --- | --- | --- | --- |
| Durable database | Firestore driver implemented (`PACEUP_BACKEND=firestore`, Admin SDK). Local JSON store is the default. | Firebase project, service-account credentials, deployed rules and indexes. | No — local driver tested; Firestore driver compiled but not run against a live project. |
| Google / GitHub sign-in | Firebase client SDK wiring implemented; buttons render only when configured. | Firebase Auth providers + `NEXT_PUBLIC_FIREBASE_*` config. | No — buttons hidden without config. |
| Email (verification, reset, notifications) | Resend integration implemented; falls back to dev mailbox. | `RESEND_API_KEY`, verified sender domain (SPF/DKIM). | Dev mailbox `/dev/mail` tested; real delivery not tested. |
| SMS OTP | Twilio integration implemented; falls back to a development OTP panel. | `TWILIO_*` credentials and a sender number. | Dev OTP flow tested; real SMS not tested. |
| Media storage | Cloudinary signed upload implemented; local disk driver is the fallback and is authorization-checked. | `CLOUDINARY_*` credentials. | Local driver tested (upload/download/delete/quota); Cloudinary not tested. |
| Payments | Flutterwave hosted checkout + hash-verified webhook + API re-verification + idempotency implemented. Sandbox provider drives the same activation pipeline. | `FLUTTERWAVE_*` keys and a public webhook URL. | Sandbox pipeline tested end-to-end; live Flutterwave not tested. |
| Paddle / FastSpring | **Not implemented.** Environment placeholders exist only. | A provider driver would need to be written after merchant approval. | No. |
| AI assistance | 17 server-side Gemini features implemented with quotas, confirmation, and advisory-only output. | `GEMINI_API_KEY`. | Not executed without a key; the UI honestly reports “Gemini is not configured” and produces no fabricated output. |

## Architectural limitations

- **Local JSON store** (`.data/db.json`) serializes the whole database into a single file. It is intended for development and single-instance demos. It is not a production database: no multi-process safety, no per-document transactions across processes, and data is lost if the volume is ephemeral.
- **Local media driver** writes to `.data/media`. On serverless or container platforms without a persistent volume, uploaded files will disappear on redeploy. Use Cloudinary (or another persistent store) in production.
- **Realtime SSE** uses an in-process event emitter. It works on a single long-running Node server. Serverless platforms that cannot hold long-lived connections need a managed pub/sub (e.g. Firestore listeners or Redis) instead.
- **Rate limiting** is an in-memory sliding window. It is effective on one instance; a multi-instance deployment should use a shared counter (Redis or equivalent).
- **Firestore indexes**: `firestore.indexes.json` covers the composite queries used in this codebase, but some inequality + `orderBy` combinations can still require an additional index; Firestore returns a console link if so. Validate with the emulator before launch.
- **Timezone handling** stores each project's timezone and validates date windows server-side. Calendar rendering uses the browser's local time; cross-timezone day-boundary edge cases deserve a dedicated test pass.
- **English only.** No i18n framework is wired in.
- **Legal pages** are product templates, not legal advice; have counsel review them before launch.
- **Accessibility**: keyboard focus states, reduced-motion support, labels and semantic roles are implemented, and controls are keyboard reachable. A formal WCAG 2.1 AA audit (axe/Lighthouse with assistive technology) has not been performed.
- **AI output** is never auto-applied. If Gemini returns unsafe or low-quality content, a person must reject it; no review decision, suspension or discipline can be triggered by AI.

## Test-environment notes

- The Playwright suite starts its own server on port **3100** with an isolated data dir (`.data-e2e`) and a seeded bootstrap admin provided via environment variables (never hardcoded in source). It wipes `.data-e2e` before each run.
- The suite requires an **empty port 3100**; do not run a second server on it while testing.
- The sandbox payment provider is enabled only for the E2E server run via `ENABLE_DEMO_PAYMENTS=true`. Production deployments must leave it `false`.
- **Browser coverage is Chromium only** in this environment. The `mobile` Playwright project emulates a Pixel 7 viewport on Chromium; WebKit (Safari engine) is not installed here, so the mobile suite is a responsive-layout smoke test, not a Safari-engine compatibility test. Firefox is likewise not exercised.
- The `docs` Playwright project (`npx playwright test --project=docs`) captures the committed screenshots in `docs/screenshots/` from the real running app.
- Browser automation was also used during development against the local dev server (`:3000`) for exploratory verification; the committed Playwright suite is the reproducible record.