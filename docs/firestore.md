# Firestore deployment notes

PaceUp ships two interchangeable data backends behind one `DataStore` interface:

- `PACEUP_BACKEND=local` (default) — JSON file store in `.data/db.json`, for development.
- `PACEUP_BACKEND=firestore` — Firestore through the Firebase **Admin SDK**, for production.

All reads and writes happen on the server. The browser never receives a Firestore handle or a privileged credential.

## 1. Create the project

1. Create a Firebase project and a Firestore database (Native mode).
2. Create a service account with Firestore access and download its JSON key.
3. Set the server environment:

```env
PACEUP_BACKEND=firestore
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=firebase-adminsdk-...@your-project-id.iam.gserviceaccount.com
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

`FIREBASE_PRIVATE_KEY` is read server-side only and passed to `admin.credential.cert`; it must never be exposed with a `NEXT_PUBLIC_` prefix. If both client email and private key are omitted, the driver falls back to Application Default Credentials (useful on Google Cloud).

## 2. Deploy the rules

`firestore.rules` denies every client SDK read and write:

```
match /{document=**} {
  allow read, write: if false;
}
```

This is intentional. Authorization is enforced in `src/lib/permissions.ts` and `src/server/access.ts` before any Admin SDK call. Admin SDK traffic bypasses rules, so deny-all protects against a leaked client config, a stolen ID token, or a future bug that accidentally initializes the client SDK.

```bash
firebase deploy --only firestore:rules
```

## 3. Deploy the indexes

`firestore.indexes.json` contains the composite indexes used by the service layer (task boards, calendar ranges, membership lookups, notifications, messages, etc.).

```bash
firebase deploy --only firestore:indexes
```

Firestore returns a console link when a query needs an index that is not deployed — deploy those as they appear, or test the whole app against the emulator first.

## 4. Seeding

Platform defaults (plans, storage packages, platform settings) are inserted by:

```bash
npm run db:seed
```

With `PACEUP_BACKEND=firestore` the seeder writes to the real project. It refuses to run when `NODE_ENV=production` and never creates demo users, payments or analytics. A bootstrap admin can be created **only** by explicitly supplying `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD`; afterwards manage roles from Super admin → Users.

## 5. Collections

Collections match the local driver names: `users`, `projects`, `project_members`, `phases`, `batches`, `tasks`, `comments`, `invitations`, `messages`, `notifications`, `resources`, `subscriptions`, `payments`, `invoices`, `polls`, `portfolio_shares`, `portfolio_requests`, `recommendations`, `audit_logs`, `ai_usage`, `verification_tokens`, `phone_otps`, `outbox`, `webhook_events`, `platform_settings`, `plan_definitions`, `storage_packages`.

`DataStore` exposes `get`, `insert`, `update`, `remove`, `find({ where, orderBy, limit, offset })` and `count`; the Firestore driver translates `where` operators (`==`, `!=`, `>`, `>=`, `<`, `<=`, `in`, `array-contains`) into Firestore queries.

## 6. Verification checklist before production

- [ ] Rules deployed and verified: client SDK reads/writes fail from the console.
- [ ] All composite indexes deployed; no “index required” errors in server logs.
- [ ] `npm run build` and the Playwright suite pass against the Firestore-backed environment.
- [ ] Session secrets rotated; `AUTH_SECRET` set to 32+ random bytes.
- [ ] `ENABLE_DEMO_PAYMENTS=false`.
- [ ] Cloudinary, Resend, Twilio, Flutterwave (or chosen provider) credentials configured and webhook URL registered.
- [ ] Backup/export policy for Firestore configured.

The Firestore driver has been type-checked and shipped, but this environment did not have a Firebase project to run it against — validate it in staging using the checklist above before trusting it in production.