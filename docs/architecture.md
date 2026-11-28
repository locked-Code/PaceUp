# PaceUp architecture

This document describes how the running system is put together. It reflects the code in this repository, including the local-development fallbacks and the production integrations.

## 1. System context

```mermaid
flowchart LR
  subgraph Browser
    UI[Next.js App Router UI<br/>React 19 client components]
  end

  subgraph Server["Next.js server (Node runtime)"]
    RSC[Server Components<br/>pages & layouts]
    ACT[Server Actions<br/>mutations, auth guard]
    API[Route handlers<br/>/api/webhooks, /api/account/export,<br/>/api/resources/:id/download, /api/realtime/stream]
    SVC[Domain services]
    ENT[Entitlements & permissions]
    DS[(DataStore)]
  end

  subgraph External["External providers (optional)"]
    FB[Firebase Auth<br/>Google / GitHub]
    GEM[Gemini API]
    CLD[Cloudinary<br/>signed uploads]
    PAY[Flutterwave<br/>hosted checkout]
    MAIL[Resend email<br/>Twilio SMS]
  end

  UI -- "cookies (httpOnly JWT)" --> RSC
  UI -- "server action calls" --> ACT
  UI -- "SSE" --> API
  RSC --> SVC
  ACT --> ENT --> SVC
  API --> SVC
  SVC --> DS
  DS -. "PACEUP_BACKEND" .-> LOCAL[(Local JSON store<br/>.data/db.json)]
  DS -. "PACEUP_BACKEND" .-> FS[(Firestore<br/>Admin SDK)]
  SVC --> GEM
  SVC --> CLD
  SVC --> PAY
  SVC --> MAIL
  UI --> FB
```

Key invariant: **the browser never receives privileges.** It can render controls, but every read of privileged data and every mutation goes through a server component, server action or route handler that re-derives the user from the session cookie and re-checks capabilities.

## 2. Request layering

```mermaid
flowchart TB
  PAGE[app/**/page.tsx<br/>server component] --> REQ[requireUser / requireAdmin]
  REQ --> SVC[server/services/*<br/>business logic + queries]
  SVC --> ACC[server/access.ts<br/>project membership + capabilities]
  SVC --> STORE[(DataStore)]
  CLIENT[client component] --> ACTION["use server" action]
  ACTION --> GA[server/action-utils.ts<br/>runAction + Zod parse]
  GA --> REQ2[requireUser] --> SVC2[server/services/*] --> STORE
```

- `runAction` wraps every mutation, converting thrown `AppError`s (or Zod failures) into the discriminated `ActionResult` type `{ ok: true, data?, message? } | { ok: false, error, fieldErrors? }`.
- Inputs are validated with shared Zod schemas (`src/lib/validators.ts`), so client and server agree on constraints.
- `revalidatePath` is called after mutations; the SSE endpoint also emits a lightweight "something changed" signal so open tabs refresh.

## 3. Data model

```mermaid
erDiagram
  users ||--o{ project_members : "is a member"
  users ||--o{ invitations : "invites / receives"
  users ||--o{ notifications : "receives"
  users ||--o{ resources : "owns"
  users ||--o{ payments : "makes"
  users ||--o{ subscriptions : "holds"
  users ||--o{ ai_usage : "consumes"
  projects ||--o{ project_members : "has"
  projects ||--o{ phases : "contains"
  projects ||--o{ batches : "contains"
  projects ||--o{ tasks : "contains"
  projects ||--o{ messages : "has chat"
  projects ||--o{ polls : "has polls"
  projects ||--o{ resources : "has files"
  phases ||--o{ batches : "contains"
  phases ||--o{ tasks : "groups"
  batches ||--o{ tasks : "groups"
  tasks ||--o{ comments : "has comments"
  payments ||--o{ invoices : "is invoiced"
  subscriptions ||--o{ invoices : "is invoiced"
  users ||--o{ audit_logs : "actor"
```

Every record is stored in a keyed collection (`users`, `projects`, `phases`, `batches`, `tasks`, `comments`, `project_members`, `invitations`, `messages`, `notifications`, `resources`, `subscriptions`, `payments`, `invoices`, `polls`, `portfolio_shares`, `portfolio_requests`, `recommendations`, `audit_logs`, `ai_usage`, `verification_tokens`, `phone_otps`, `outbox`, `webhook_events`, `platform_settings`, `plan_definitions`, `storage_packages`). The Firestore driver maps these to same-named top-level collections.

The hierarchy is strictly `Phase → Batch → Task`. Phases and batches can be renamed per project (`hierarchyLabels`), but there is no fourth level and no tasks directly under a project.

## 4. Authentication and session lifecycle

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Register form
  participant S as Server action
  participant DB as DataStore
  participant C as Session cookie

  U->>UI: name, email, phone, password, terms
  UI->>S: registerAction(payload)
  S->>S: Zod validation + password policy
  S->>DB: create user (bcrypt hash, status=active)
  S->>DB: create hashed phone OTP (+ dev code in dev)
  S-->>UI: { user, redirectTo: /verify-phone }
  UI->>U: OTP panel (dev) / SMS
  U->>UI: 6-digit code
  UI->>S: verifyPhoneAction(code)
  S->>DB: verify hash + expiry
  S->>C: set httpOnly JWT session
  S-->>UI: redirect /onboarding
  U->>UI: onboarding (3 steps)
  UI->>S: completeOnboardingAction(...)
  S-->>UI: redirect /app
```

- Sessions are a signed JWT (`jose`, HS256) containing `sub`, `role` and `ver` (token version). Changing a password, signing out other sessions, or an admin suspension increments/checks the version, invalidating old cookies server-side.
- `getCurrentUser` re-reads the user on every request and rejects deleted/suspended accounts, so demotions and suspensions take effect immediately.

## 5. Payment activation (provider-independent)

```mermaid
sequenceDiagram
  participant U as User
  participant UI as Billing page
  participant S as Server action
  participant P as Provider (Flutterwave / sandbox)
  participant W as Webhook / confirm
  participant DB as DataStore

  U->>UI: choose plan / package
  UI->>S: startSubscriptionCheckoutAction(planId, interval)
  S->>S: price from plan_definitions (server-side)
  S->>DB: create payment (pending, amount, currency)
  S->>P: create hosted checkout (or /app/billing/sandbox/<id>)
  S-->>UI: checkoutUrl
  U->>P: pay (or confirm sandbox)
  P-->>W: webhook (signature header) / sandbox confirm
  W->>W: verify signature + re-verify transaction with provider API
  W->>DB: idempotency check (webhook_events / payment status)
  W->>DB: activate payment, extend subscription, write invoice
  W->>DB: audit log + notification
  Note over UI,DB: Entitlements are recomputed from the DB on the next request.
```

- `PaymentProviderMode` is `flutterwave | demo | unconfigured`. The sandbox provider exists only when `ENABLE_DEMO_PAYMENTS=true` and is hard-blocked in production.
- The browser showing "success" never activates anything; only the verified activation path does.
- Prices are read from `plan_definitions` / `storage_packages`, never hardcoded in UI components.

## 6. Task lifecycle

```mermaid
stateDiagram-v2
  [*] --> backlog: create task
  backlog --> ready
  ready --> in_progress
  in_progress --> blocked: reason required
  blocked --> in_progress
  in_progress --> submitted: submit for review (note required)
  submitted --> approved: reviewer decision (not the submitter)
  submitted --> changes_requested: reviewer decision
  changes_requested --> in_progress
  submitted --> rejected
  backlog --> cancelled
  ready --> cancelled
  in_progress --> cancelled
  approved --> [*]: locked as history
```

- Manual transitions are restricted to `backlog / ready / in_progress / blocked / cancelled`. `submitted`, `approved` and `changes_requested` are reachable only through the submission and review actions, so the review history is always attributable to a person and timestamp.
- The submitter can never review their own work; the server enforces this in addition to hiding the review UI.
- Approved tasks cannot be edited or deleted (history lock).

## 7. Roles and capabilities

```mermaid
flowchart TB
  G[Global role: user / admin] --> CAP[can(role, status, capability)]
  P[Project role: owner / manager / lead / reviewer / contributor / viewer] --> CAP
  CAP --> SERVER[Server actions / services]
  CAP --> UI[Hide or disable controls]
  SERVER --> DATA[(DataStore)]
```

Project roles are joined to capabilities in `src/lib/permissions.ts`; project membership is resolved by `src/server/access.ts`. The Super Admin console adds platform-level capabilities (`admin.*`) and every administrative mutation writes an `audit_logs` entry.

## 8. Realtime

`GET /api/realtime/stream` keeps an authenticated SSE connection and emits change signals scoped to the user's projects. Client components subscribe through `LiveRefresh`, which calls `router.refresh()` on signal. Chat message bodies themselves are still fetched through authorized server queries — the stream only signals that something changed.

## 9. Storage and quotas

```mermaid
flowchart LR
  UP[Upload dialog] --> A[uploadResourceAction]
  A --> Q{quota check<br/>used + size <= capacity?}
  Q -- no --> ERR[Block + 100% warning]
  Q -- yes --> D{driver}
  D -- Cloudinary configured --> CL[signed upload]
  D -- otherwise --> LOC[local disk<br/>.data/media]
  CL --> R[(resources row)]
  LOC --> R
  R --> UI[Files tab + /app/storage stats]
```

Warnings fire at 80% / 90% and uploads are blocked at 100%, all checked on the server before the file is stored. Downloads go through `/api/resources/:id/download`, which re-checks project access.

## 10. AI isolation

Gemini is called only from server code (`src/lib/ai.ts`, `src/server/services/ai.ts`). The browser never sees the API key. Requests are validated, quota-checked per month, logged to `ai_usage`, and always require an explicit user confirmation before any generated text is applied to a project. AI never approves tasks, rates people, suspends accounts or changes roles — those actions have separate, human-driven reviewed paths.