import { ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "What is PaceUp?",
    a: "PaceUp is a project management and collaboration platform for individuals, freelancers and teams. It combines a consistent phase → batch → task hierarchy, task assignment and review approvals, a project calendar, real-time messaging, media resources with storage quotas, portfolios and optional AI assistance in one workspace.",
  },
  {
    q: "Is there a free plan?",
    a: "Yes. The Free plan includes core project planning, invitations, task assignment and approvals, a basic calendar, text collaboration, basic reporting and 15 MB of media storage. Limits for projects, members, tasks and AI assists are shown in the app and on the pricing page. Paid plans and independent storage packages are available when you need more.",
  },
  {
    q: "How does storage work?",
    a: "Media files are stored through Cloudinary using signed server-side uploads. Every account has a media storage allowance — 15 MB on Free — and PaceUp checks capacity before authorizing an upload, verifies the uploaded size, and blocks new uploads at 100% until you upgrade, purchase additional capacity, or delete files. Storage packages are billed separately from your platform plan, and you are never silently charged for overages.",
  },
  {
    q: "What happens when a paid plan or storage package expires?",
    a: "Uploads and paid entitlements stop when the subscription expires. We notify the owner, offer renewal and upgrade options, and keep your data during a published grace period before the retention policy applies. Customer data is never deleted immediately upon expiry.",
  },
  {
    q: "How does AI use my project data?",
    a: "AI features call Google Gemini from PaceUp's server. Only the prompt and the relevant project context you request are sent for that generation. Suggestions respect project dates, hierarchy and dependencies, and nothing is applied automatically — you review and confirm every change. AI usage is metered against your plan quota.",
  },
  {
    q: "Which payment methods are supported?",
    a: "Checkout is provider-independent. Flutterwave supports eligible card and mobile-money payments in supported countries. Global merchant-of-record checkout through Paddle or FastSpring is available after successful merchant onboarding and approval. Provider availability, currencies and recurring support vary — the actual payment currency and method are shown at checkout. Mobile-money recurring billing is never promised unless the provider supports recurring authorization.",
  },
  {
    q: "Can my team work across countries and time zones?",
    a: "Yes. Profiles include country and time zone, projects have their own time zone, and dates are validated against parent ranges. PaceUp is built for international teams and is not limited to any single country or region.",
  },
  {
    q: "Can I export or delete my data?",
    a: "You can update your profile, control visibility, export your data from account settings, and delete your account. Deletion anonymizes your personal profile while preserving project history such as completed work and review records, in line with the published retention policy.",
  },
  {
    q: "Do you verify payments and approvals?",
    a: "Yes. Paid entitlements activate only from server-verified payment events with signature validation and idempotency — never because a browser displayed a success page. Task completion requires an authorized reviewer decision, and privileged actions are written to an audit log.",
  },
];

export function Faq() {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
      {FAQS.map((item) => (
        <details key={item.q} className="group px-5 py-4">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[14px] font-medium [&::-webkit-details-marker]:hidden">
            <span>{item.q}</span>
            <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-2.5 max-w-3xl text-[13px] leading-relaxed text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
  );
}
