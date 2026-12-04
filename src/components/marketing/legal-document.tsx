import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CreditCard, FileText, Lock, RotateCcw, Scale, ShieldCheck } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { pageMetadata } from "@/lib/seo";

export const LEGAL_DOCS = {
  privacy: {
    title: "Privacy notice",
    updated: "3 December 2026",
    intro:
      "This notice explains what PaceUp collects, why, how it is protected, how long it is kept and the choices you have. It describes the platform as currently built.",
    sections: [
      {
        heading: "Information we collect",
        body: [
          "Account information: name, email address, password hash, country, time zone, profession, skills, experience, bio, avatar, website and social links you choose to add.",
          "Device location: onboarding asks your browser for your position once, and you must allow it to finish setup, because it sets your country, region and time zone. We store only the position you shared, with the derived city, region and time zone. The member map shows region-level aggregates only — an average of consenting members' positions — and never your exact point to other members. We do not track your location while you browse.",
          "Verification data: email verification status and hashed one-time tokens. Plain verification tokens are never stored. A 4-digit app passcode is stored only as a bcrypt hash.",
          "Project data: projects, phases, batches, tasks, assignments, submissions, review decisions, messages, notifications, resources, portfolio items, poll responses and ratings you create.",
          "Billing data: plan and storage subscription status, invoices and payment references. Card or mobile-money details are processed by the payment provider and are not stored on PaceUp servers.",
          "Technical data: session identifiers, coarse request metadata (IP address for rate limiting and security), user agent, audit events and aggregated usage counters.",
          "Anonymous geography: a privacy-friendly cookie stores a coarse country/time-zone context derived from your IP address (via Cloudflare's country header or a free IP lookup) so the app can show sensible local times. It is not linked to your account and can be cleared with your cookies.",
        ],
      },
      {
        heading: "Why we process it",
        body: [
          "To provide the service: authenticate you, run projects, deliver notifications and calculate entitlements.",
          "To keep the platform safe: rate limiting, abuse prevention, audit logging and security monitoring.",
          "To bill correctly: reconcile provider events, issue invoices and prevent duplicate charges.",
          "To improve the product: aggregated, non-identifying usage statistics and error diagnostics.",
          "To meet legal obligations and respond to lawful requests.",
        ],
      },
      {
        heading: "Sharing and processors",
        body: [
          "Firebase Cloud Storage stores files uploaded on paid plans. Uploads are authorized and size-checked on the server, and the browser never receives privileged Firebase credentials.",
          "Google Firebase / Firestore stores application data when the Firestore backend is enabled; the local driver stores data on the deployment host.",
          "Resend (email) delivers verification messages and notifications when configured. PaceUp does not use SMS one-time codes.",
          "Google Gemini processes prompts and the project context you explicitly submit to AI features. Keys remain server-side.",
          "Flutterwave processes checkout, refunds and verified webhook events. PaceUp never stores full card or mobile-money credentials.",
          "BigDataCloud's free reverse-geocoding endpoint receives the coordinates you choose to share, once, to return a city and region name. No account identifier is sent with that lookup.",
          "We do not sell personal data. We do not share private contact details with other users unless you choose to make a field visible.",
        ],
      },
      {
        heading: "Retention",
        body: [
          "Active account data is retained while your account exists. Deleted accounts are anonymized: your personal profile is removed or replaced with an anonymous identity, while project history such as completed work, approvals and financial records is retained for integrity and legal reasons.",
          "Verification tokens, one-time codes and session records expire and are cleaned up. Support tickets and audit logs are retained for a limited operational period.",
          "Media files remain until deleted by an authorized user or removed under the storage retention policy after an account is closed.",
        ],
      },
      {
        heading: "Your choices and rights",
        body: [
          "You can view and edit your profile, control field visibility, export your data and delete your account from settings.",
          "Location: PaceUp requires your device position during onboarding to set your country, region and time zone. You can replace a stored position at any time from settings, or contact support to remove stored coordinates.",
          "You can request correction, restriction or deletion of specific data by contacting support. We respond within a reasonable period and explain any legal retention obligations.",
          "You can withdraw consent for optional communications; essential service messages still apply.",
        ],
      },
      {
        heading: "Cookies and local storage",
        body: [
          "PaceUp uses a single essential session cookie (HttpOnly, SameSite=Lax) to keep you signed in, plus preference cookies for theme, accent, density and font size before your database preferences load, and a short-lived geography cookie (coarse country/time zone derived from your IP) used for local times and onboarding defaults. We do not use advertising trackers.",
        ],
      },
      {
        heading: "International transfers and children",
        body: [
          "Processors may store data in regions outside your country. We select providers with appropriate safeguards and disclose processor categories above.",
          "PaceUp is not directed to children under 16. If you believe a child has created an account, contact us so we can remove it.",
        ],
      },
      {
        heading: "Contact",
        body: [
          `Privacy questions: ${SUPPORT_EMAIL}. Security reports are prioritized; see the security page for safe disclosure guidance.`,
        ],
      },
    ],
  },
  terms: {
    title: "Terms of service",
    updated: "27 November 2026",
    intro:
      "These terms describe the agreement between you and PaceUp for use of the platform. By creating an account you accept them.",
    sections: [
      {
        heading: "Your account",
        body: [
          "You must provide accurate information, keep your credentials secure and are responsible for activity under your account. You must be at least 16 years old.",
          "You may not share accounts, impersonate others, or use the service to violate applicable law, infringe intellectual property or distribute malware.",
        ],
      },
      {
        heading: "Acceptable use",
        body: [
          "Do not upload unlawful content, attempt to bypass authorization or quotas, probe the platform without written permission, scrape other users' data, or interfere with the service.",
          "We may suspend accounts that create security, legal or operational risk. Where appropriate, we notify the account owner, preserve relevant records and provide a path to appeal.",
        ],
      },
      {
        heading: "Subscriptions, storage and payments",
        body: [
          "Paid plans and storage are billed through Flutterwave, the payment provider shown at checkout. Catalogue prices are in USD. Checkout displays the payment method, the provider fee and the exact total before you pay; local currency and available methods depend on Flutterwave and your country.",
          "Paid access activates only after a verified payment event. A browser success page alone does not grant entitlements.",
          "Recurring billing is offered only where Flutterwave supports the selected method. Where recurring authorization is unavailable, renewal is manual and we notify you before expiry. Failed payments may enter a grace period, after which paid features pause.",
          "You may cancel renewal at any time; access continues until the end of the paid period. Refunds follow the refund policy. Storage overages are never charged silently: uploads are blocked at the allowance until you upgrade, buy additional capacity or delete files.",
        ],
      },
      {
        heading: "Content and intellectual property",
        body: [
          "You retain ownership of content you create. You grant PaceUp the limited license needed to host, process and display it to operate the service.",
          "PaceUp's software, brand assets and design remain our property. The PaceUp logo may not be altered, recolored or reused to imply endorsement.",
        ],
      },
      {
        heading: "AI features",
        body: [
          "AI output is assistive. It may be incomplete or incorrect. You are responsible for reviewing suggestions before applying them. PaceUp never automatically changes project data based on AI output, and AI assessments do not trigger disciplinary action.",
          "AI usage is subject to plan quotas and may be limited to protect the service.",
        ],
      },
      {
        heading: "Availability and liability",
        body: [
          "We aim for reliable service but do not guarantee uninterrupted availability. Maintenance, third-party outages and force majeure may interrupt access.",
          "To the maximum extent permitted by law, PaceUp is not liable for indirect or consequential loss, lost profits or data loss beyond what reasonable backups can restore. Nothing in these terms excludes liability that cannot be excluded by law.",
        ],
      },
      {
        heading: "Changes and termination",
        body: [
          "We may update these terms and will surface material changes in the app. Continued use after the effective date constitutes acceptance.",
          "You may stop using the service and delete your account at any time. We may terminate for material breach, with notice where practical.",
        ],
      },
      {
        heading: "Contact",
        body: [`Questions about these terms: ${SUPPORT_EMAIL}.`],
      },
    ],
  },
  security: {
    title: "Security",
    updated: "27 November 2026",
    intro:
      "Security is enforced in the architecture, not promised in marketing. This page summarizes the controls actually implemented and the limitations you should know.",
    sections: [
      {
        heading: "Authentication",
        body: [
          "Passwords are hashed with bcrypt (12 rounds) and never returned by the API. Sessions use signed HS256 JWTs in an HttpOnly, SameSite=Lax cookie with a seven-day lifetime. A separate 4-digit app passcode, also stored as a bcrypt hash, locks the interface whenever the app reloads.",
          "Each user has a token version; changing a password or revoking sessions invalidates existing tokens. Email verification uses hashed, expiring tokens with rate limits. Phone numbers are optional profile fields and are not used for SMS authentication.",
          "OAuth via Google and GitHub is available when those providers are configured. Social sign-in requires the same policy acceptance as email registration.",
        ],
      },
      {
        heading: "Authorization",
        body: [
          "Every server action re-checks the caller's identity and project role. Capabilities are derived from roles (owner, manager, lead, reviewer, contributor, viewer) and project state; client-provided roles or entitlement flags are never trusted.",
          "Firestore security rules are deny-by-default when the Firestore backend is used. Local deployments enforce the same checks in server code.",
          "Privileged administrative actions are recorded in an audit log with actor, target, action and timestamp.",
        ],
      },
      {
        heading: "Input and output",
        body: [
          "All forms are validated with shared Zod schemas on the client and re-validated on the server. Rich text is sanitized before storage and again before display; links are forced to open in a new tab with noopener/noreferrer.",
          "Security headers, a content security policy and frame restrictions are configured at the application level. File uploads are limited by type and size, and external links are treated as untrusted.",
        ],
      },
      {
        heading: "Payments and storage",
        body: [
          "Checkout is provider-independent. Webhooks are verified with signatures, deduplicated with idempotency keys and reconciled against provider records. Entitlements are granted only from verified server events.",
          "Media uploads are written to Cloudflare R2 (or local disk in development) through server-authorized paths. The browser never receives storage credentials. Uploaded size is verified before usage is recorded, and quota checks occur before authorization. The Free plan includes 20 MB of storage.",
        ],
      },
      {
        heading: "Secrets and infrastructure",
        body: [
          "Firebase Admin credentials, Cloudflare R2 service credentials, Gemini keys, mail credentials and payment secrets live only in server environment variables. They are never bundled into client code, and .env files are git-ignored.",
          "Rate limiting protects authentication, verification, contact and AI endpoints. The included limiter is in-memory and suited to a single node; multi-node deployments should use a shared limiter such as Redis.",
        ],
      },
      {
        heading: "Reporting a vulnerability",
        body: [
          `Email ${SUPPORT_EMAIL} with a description, reproduction steps and impact. Do not access other users' data, disrupt the service or test against production accounts you do not own. We acknowledge reports and coordinate disclosure in good faith.`,
        ],
      },
      {
        heading: "Honest limitations",
        body: [
          "PaceUp does not claim certifications such as SOC 2 or ISO 27001 unless they are independently obtained and published.",
          "Backups and disaster recovery depend on the deployment's database configuration; see the maintenance documentation for the recommended setup.",
          "Third-party providers have their own security posture; review their documentation before relying on them for regulated data.",
        ],
      },
    ],
  },
billing: {
    title: "Billing & checkout",
    updated: "29 November 2026",
    intro:
      "This page explains how PaceUp prices, charges and renews paid plans, and what the checkout screen shows before you pay.",
    sections: [
      {
        heading: "Plans and catalogue prices",
        body: [
          "Free plan: 2 projects, 20 MB of storage and 20 AI assists per month, no project chat. A new device also gets a one-time 7-day trial that allows a 3rd project creation. When the trial ends the workspace moves to the Free plan — nothing is deleted.",
          "Pro is $13/month, Premium $27/month, Max $58/month, Organization starts at $185/month for 10 seats and 500 projects, Institution is $399/month for 500 students and 50 lecturers, and standalone Supervision is $39/month. Annual billing charges ten months for twelve.",
          "Add-ons: extra Organization seats are $10/month each; extra Institution capacity is $99/month per additional 500 students.",
          "Catalogue prices are the amount PaceUp must receive for the service. Payment-provider fees are shown separately at checkout.",
        ],
      },
      {
        heading: "Payment methods and fees",
        body: [
          "Checkout asks you to choose a payment method before paying. The fee depends on the method: card payments are planned at 6% and mobile money at 3%. The exact provider fee is displayed with the total before you confirm.",
          "PaceUp grosses the charge up so the service price is still received after the provider fee. For example, a $7 Pro plan paid by card is displayed with its fee and total rather than hiding the difference.",
          "Flutterwave determines which methods are available in your country and may add local taxes or currency conversion. PaceUp stores the base amount, fee, net amount and currency for every payment.",
        ],
      },
      {
        heading: "Activation and renewal",
        body: [
          "Paid access activates only after PaceUp verifies the transaction server-side or receives a signed Flutterwave webhook. A browser success page never grants access by itself.",
          "Where the payment method supports recurring charges, renewal is automatic at the end of the period. Where it does not, you receive a reminder before expiry and renew manually.",
          "If a renewal fails, the account enters a short grace period. After that, paid features pause and the workspace becomes read-only until payment succeeds.",
        ],
      },
      {
        heading: "Changing plans",
        body: [
          "Upgrades take effect after a verified payment. Downgrades and plan switches are prorated against the remaining paid period where the provider supports it; otherwise the new plan starts at the next renewal.",
          "Organization seats, storage, AI assists and project allowances are configurable. Volume discounts apply at 10 seats (10%) and 25 seats (20%).",
        ],
      },
      {
        heading: "Disputes and support",
        body: [
          `If a charge looks wrong, contact ${SUPPORT_EMAIL} with the invoice number before opening a chargeback. Verified billing errors are corrected promptly.`,
          "Nothing in this page limits rights that applicable consumer law gives you.",
        ],
      },
    ],
  },
  refunds: {
    title: "Refund policy",
    updated: "29 November 2026",
    intro:
      "We refund unused paid service inside a clear window and disclose exactly what is returned. Payment-provider fees are not returned to PaceUp, so they are deducted from the refund.",
    sections: [
      {
        heading: "The 7-day unused-service window",
        body: [
          "You may request a refund within 7 days of a successful payment if you have not used the paid service in that period: no paid uploads, no project chat, no AI assists above the trial allowance and no paid exports.",
          "Requests after 7 days, or after meaningful use of the paid features, are reviewed case by case but are not guaranteed.",
          "Organization invoices are reviewed individually because seats and storage may already be allocated to members.",
        ],
      },
      {
        heading: "What is refunded",
        body: [
          "The refund is the net amount PaceUp actually received: the total you paid minus the payment-provider fee and any non-recoverable currency-conversion cost. The fee is shown on the payment record and invoice.",
          "Example: if you paid $7.45 by card and the provider retained $0.42, the refundable amount is $7.03. We do not silently keep more than the provider kept.",
          "Where Flutterwave charges a separate refund fee, that fee is also deducted and shown before the refund is confirmed.",
        ],
      },
      {
        heading: "How refunds are processed",
        body: [
          "Approved refunds are sent back through Flutterwave to the original payment method. Card refunds typically take 3–15 business days; mobile money 3–5 business days; bank transfers 24–48 hours. These timelines are set by the provider and your bank.",
          "When a refund completes, the related subscription is canceled and paid entitlements end. Files you uploaded remain available read-only for the retention period so you can export them.",
          "If the provider rejects a refund, we tell you why and offer an alternative where one exists.",
        ],
      },
      {
        heading: "Chargebacks",
        body: [
          "Please contact support before opening a chargeback. A chargeback can suspend the account while the bank investigates and may add fees that PaceUp cannot recover.",
        ],
      },
      {
        heading: "How to request",
        body: [
          `Open Billing in the app and choose “Request a refund” on an eligible payment, or email ${SUPPORT_EMAIL} with your invoice number and reason. We acknowledge requests and record the outcome in the billing history.`,
        ],
      },
    ],
  },
} as const;

export type LegalSlug = keyof typeof LEGAL_DOCS;

export function isLegalSlug(value: string): value is LegalSlug {
  return value in LEGAL_DOCS;
}

export function legalMetadata(slug: LegalSlug): Metadata {
  const doc = LEGAL_DOCS[slug];
  return pageMetadata({
    title: doc.title,
    description: doc.intro,
    path: `/legal/${slug}`,
    type: "article",
  });
}

export function LegalDocumentPage({ slug }: { slug: string }) {
  if (!isLegalSlug(slug)) notFound();
  const doc = LEGAL_DOCS[slug];
  const icons = { privacy: Lock, terms: Scale, security: ShieldCheck, billing: CreditCard, refunds: RotateCcw } as const;
  const Icon = icons[slug];

  return (
    <div className="section-shell max-w-4xl py-14">
      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
        <FileText className="size-3.5" /> Legal · Updated {doc.updated}
      </div>
      <h1 className="mt-3 text-4xl font-semibold tracking-tight">{doc.title}</h1>
      <p className="mt-3 max-w-2xl text-[14px] leading-relaxed text-muted-foreground">{doc.intro}</p>

      <div className="mt-8 rounded-lg border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            This page is provided for transparency about how the platform is built and operated. It is not legal
            advice. Organizations with specific compliance needs should review these terms with qualified counsel
            and the platform owner.
          </p>
        </div>
      </div>

      <div className="mt-10 space-y-9">
        {doc.sections.map((section, i) => (
          <section key={section.heading}>
            <h2 className="text-[17px] font-semibold tracking-tight">
              {i + 1}. {section.heading}
            </h2>
            <div className="mt-2 space-y-2.5">
              {section.body.map((paragraph) => (
                <p key={paragraph} className="text-[13px] leading-relaxed text-muted-foreground">
                  {paragraph}
                </p>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-6">
        <p className="text-[12px] text-muted-foreground">
          Questions? <Link href="/contact" className="font-medium text-primary underline underline-offset-4">Contact support</Link>
        </p>
        <Link href="/legal" className="inline-flex items-center gap-1 text-[12px] font-medium text-primary">
          All legal documents <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
