import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, FileText, Lock, Scale, ShieldCheck } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/constants";

export const LEGAL_DOCS = {
  privacy: {
    title: "Privacy notice",
    updated: "27 November 2026",
    intro:
      "This notice explains what PaceUp collects, why, how it is protected, how long it is kept and the choices you have. It describes the platform as currently built.",
    sections: [
      {
        heading: "Information we collect",
        body: [
          "Account information: name, email address, password hash, country, time zone, profession, skills, experience, bio, avatar, website and social links you choose to add.",
          "Verification data: email verification status and, if you verify a phone number, the phone number and a hashed one-time code. Plain codes are never stored.",
          "Project data: projects, phases, batches, tasks, assignments, submissions, review decisions, messages, notifications, resources, portfolio items, poll responses and ratings you create.",
          "Billing data: plan and storage subscription status, invoices and payment references. Card or mobile-money details are processed by the payment provider and are not stored on PaceUp servers.",
          "Technical data: session identifiers, coarse request metadata (IP address for rate limiting and security), user agent, audit events and aggregated usage counters.",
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
          "Cloudinary stores media files you upload. Uploads are authorized by signed server requests.",
          "Google Firebase / Firestore stores application data when the Firestore backend is enabled; the local driver stores data on the deployment host.",
          "Resend (email) and Twilio (SMS) deliver verification messages and notifications when configured.",
          "Google Gemini processes prompts and the project context you explicitly submit to AI features. Keys remain server-side.",
          "Payment providers (for example Flutterwave, Paddle or FastSpring, depending on your region and merchant approval) process checkout and send verified webhook events.",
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
          "You can request correction, restriction or deletion of specific data by contacting support. We respond within a reasonable period and explain any legal retention obligations.",
          "You can withdraw consent for optional communications; essential service messages still apply.",
        ],
      },
      {
        heading: "Cookies and local storage",
        body: [
          "PaceUp uses a single essential session cookie (HttpOnly, SameSite=Lax) to keep you signed in, plus preference cookies for theme, accent, density and font size before your database preferences load. We do not use advertising trackers.",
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
          "Paid plans and storage packages are billed through the payment provider shown at checkout. Prices are displayed in USD. Local currency, taxes and available methods depend on the provider and your country.",
          "Paid access and storage capacity activate only after a verified payment event. A browser success page alone does not grant entitlements.",
          "Recurring billing is offered only where the provider supports it. Where recurring authorization is unavailable, renewal is manual and we notify you before expiry. Failed payments may enter a grace period, after which paid features pause.",
          "You may cancel renewal at any time; access continues until the end of the paid period. Refunds are handled according to the provider's policy and applicable law. Storage overages are never charged silently: uploads are blocked at the allowance until you upgrade, buy additional capacity or delete files.",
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
          "Passwords are hashed with bcrypt (12 rounds) and never returned by the API. Sessions use signed HS256 JWTs in an HttpOnly, SameSite=Lax cookie with a seven-day lifetime.",
          "Each user has a token version; changing a password or revoking sessions invalidates existing tokens. Email verification and phone verification use hashed, expiring tokens and six-digit one-time codes with attempt limits.",
          "Multi-factor options may be enabled by deployment administrators. OAuth via Google and GitHub is available when those providers are configured.",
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
          "Media uploads use short-lived signed Cloudinary parameters generated on the server; the browser never receives the API secret. Uploaded size is verified before usage is recorded, and quota checks occur before authorization.",
        ],
      },
      {
        heading: "Secrets and infrastructure",
        body: [
          "Firebase Admin credentials, Cloudinary secrets, Gemini keys, mail/SMS credentials and payment secrets live only in server environment variables. They are never bundled into client code, and .env files are git-ignored.",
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
} as const;

export type LegalSlug = keyof typeof LEGAL_DOCS;

export function isLegalSlug(value: string): value is LegalSlug {
  return value in LEGAL_DOCS;
}

export function legalMetadata(slug: LegalSlug): Metadata {
  const doc = LEGAL_DOCS[slug];
  return { title: doc.title, description: doc.intro };
}

export function LegalDocumentPage({ slug }: { slug: string }) {
  if (!isLegalSlug(slug)) notFound();
  const doc = LEGAL_DOCS[slug];
  const icons = { privacy: Lock, terms: Scale, security: ShieldCheck } as const;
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
