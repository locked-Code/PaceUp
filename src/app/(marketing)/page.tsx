import Link from "next/link";
import type { Metadata } from "next";
import {
  ArrowRight,
  BarChart3,
  BrainCircuit,
  CalendarRange,
  Check,
  CheckCircle2,
  ClipboardCheck,
  CloudUpload,
  FolderKanban,
  Gauge,
  Globe2,
  HardDrive,
  Layers,
  Lock,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  Timer,
  UserCheck,
  Users,
  Workflow,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/controls";
import { Faq, FAQS } from "@/components/marketing/faq";
import { PricingCards } from "@/components/marketing/pricing-cards";
import { ProductPreview } from "@/components/marketing/product-preview";
import { getPublicPricing } from "@/server/site";
import { getSitePageText } from "@/server/services/cms";
import { getCurrentUser } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { JsonLd } from "@/components/seo/json-ld";
import { faqSchema, softwareApplicationSchema } from "@/lib/seo";

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    title: "PaceUp — Plan Smart. Move Forward.",
    description:
      "International project management, task approvals, team chat, files and AI planning in one calm workspace.",
    url: "/",
    siteName: "PaceUp",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "PaceUp — Plan Smart. Move Forward.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PaceUp — Plan Smart. Move Forward.",
    description: "Projects, tasks, approvals and collaboration for teams everywhere.",
    images: ["/opengraph-image"],
  },
};

const FEATURES = [
  {
    icon: Layers,
    title: "One hierarchy, zero confusion",
    body: "Phase → batch → task, with renameable levels and date validation against parent ranges. Never a fourth level.",
  },
  {
    icon: ClipboardCheck,
    title: "Approvals that mean something",
    body: "Tasks are submitted with evidence and only complete after an authorized reviewer approves. Every decision is stored.",
  },
  {
    icon: MessagesSquare,
    title: "Real-time collaboration",
    body: "Project chat with replies, reactions and edits, plus live notifications that deep-link to the exact task.",
  },
  {
    icon: CalendarRange,
    title: "Calendars with guardrails",
    body: "Year, quarter, month, week, day and agenda views. Overlap warnings, overdue flags and schedule variance.",
  },
  {
    icon: CloudUpload,
    title: "Managed media, honest quotas",
    body: "Secure cloud uploads, server-verified file sizes and enforceable quotas — Free includes 20 MB, Pro starts at 100 MB.",
  },
  {
    icon: BrainCircuit,
    title: "AI that waits for your call",
    body: "Draft objectives, phases, tasks and risk analyses with Gemini. Review every suggestion before anything changes.",
  },
  {
    icon: UserCheck,
    title: "Six project roles",
    body: "Owner, manager, lead, reviewer, contributor and viewer — enforced on the server, not just hidden in the UI.",
  },
  {
    icon: Gauge,
    title: "Built for sustainable business",
    body: "A pricing engine with configurable cost assumptions, target margins, provider reconciliation and usage alerts.",
  },
];

const PIPELINE = [
  { label: "Backlog", tone: "bg-slate-400" },
  { label: "Ready", tone: "bg-sky-500" },
  { label: "In progress", tone: "bg-brand" },
  { label: "Submitted", tone: "bg-violet-500" },
  { label: "Changes requested", tone: "bg-amber-500" },
  { label: "Approved", tone: "bg-emerald-500" },
];

export default async function LandingPage() {
  const [{ plans, packages }, user, content] = await Promise.all([
    getPublicPricing(),
    getCurrentUser(),
    getSitePageText("landing"),
  ]);
  const premium = plans.find((p) => p.isPremium);
  const headline = content["Headline"] ?? "Plan smart.\nMove forward.";
  const [headlineFirst, ...headlineRest] = headline.split("\n");
  const headlineSecond = headlineRest.join(" ").trim();
  const subheadline =
    content["Subheadline"] ??
    "PaceUp brings phases, batches, tasks, approvals, calendars and team conversation into one calm workspace — so every project moves at a steady, visible pace. For freelancers, teams and organizations in every time zone.";
  const primaryCta = content["Primary call to action"] ?? "Start free";

  return (
    <>
      <JsonLd data={[softwareApplicationSchema(plans), faqSchema(FAQS)]} />
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 marketing-grid opacity-70" aria-hidden />
        <div className="absolute inset-0 hero-glow" aria-hidden />
        <div className="section-shell relative grid gap-12 py-16 lg:grid-cols-[1.02fr_1fr] lg:items-center lg:py-24">
          <div className="animate-fade-up">
            <Badge variant="outline" className="gap-1.5 bg-card/70 px-2 py-1 text-[11px] backdrop-blur">
              <Sparkles className="size-3 text-primary" />
              Project management, without the noise
            </Badge>
            <h1 className="mt-5 max-w-[15ch] text-balance text-[42px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-[56px] lg:text-[64px]">
              {headlineFirst}
              {headlineSecond && (
                <>
                  <br />
                  <span className="text-gradient">{headlineSecond}</span>
                </>
              )}
            </h1>
            <p className="mt-5 max-w-xl text-pretty text-[15px] leading-relaxed text-muted-foreground sm:text-base">
              {subheadline}
            </p>
            <div className="mt-7 flex flex-col gap-2.5 sm:flex-row">
              <Button asChild size="lg">
                <Link href={user ? "/app" : "/register"}>
                  {user ? "Open console" : primaryCta} <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline">
                <Link href="#how">See how PaceUp works</Link>
              </Button>
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-primary" /> Free plan · 2 projects · 20 MB storage
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-primary" /> No credit card required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="size-3.5 text-primary" /> Your data stays yours
              </span>
            </p>
          </div>
          <div className="animate-fade-up animate-delay-200">
            <ProductPreview />
          </div>
        </div>

        <div className="border-t border-border bg-card/60">
          <div className="section-shell grid grid-cols-2 divide-x divide-border/70 md:grid-cols-4">
            {[
              { value: "3", label: "Levels: phase → batch → task" },
              { value: "6", label: "Project roles with server checks" },
              { value: "20", label: "Curated accent presets" },
              { value: "7 days", label: "Free trial duration" },
            ].map((item) => (
              <div key={item.label} className="px-4 py-5 first:pl-0 last:pr-0 md:px-6">
                <p className="text-xl font-semibold tracking-tight">{item.value}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{item.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="section-shell scroll-mt-24 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <p className="label-caps">How PaceUp works</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            From first plan to final approval
          </h2>
          <p className="mt-3 text-pretty text-[15px] text-muted-foreground">
            A consistent rhythm for every project: shape the plan, coordinate the people, and prove the work.
          </p>
        </div>

        <div className="mt-12 grid gap-4 lg:grid-cols-3">
          {[
            {
              step: "01",
              icon: FolderKanban,
              title: "Plan the work",
              body: "Create a project with dates, objectives, deliverables, risks and a cover image. Rename the hierarchy to fit your world — term/module, stage/work package, or sprint/milestone.",
              points: ["Draft before the start date", "Invite members early", "Explicit activation"],
            },
            {
              step: "02",
              icon: Workflow,
              title: "Run the rhythm",
              body: "Break work into phases and batches, then assign tasks to up to 20 people. The calendar validates every date against its parent, warns on overlaps and flags overdue work.",
              points: ["Assignees by checkbox or all members", "Dependencies and blockers", "Live team chat"],
            },
            {
              step: "03",
              icon: CheckCircle2,
              title: "Prove the outcome",
              body: "Assignees submit completion with evidence. Reviewers approve or request changes with a reason. Approved work is immutable history — every decision recorded in the audit trail.",
              points: ["Reviewer identity and date stored", "Full review history", "Portfolio-ready contributions"],
            },
          ].map((card) => (
            <div key={card.step} className="group relative rounded-lg border border-border bg-card p-6 shadow-card">
              <div className="flex items-center justify-between">
                <span className="flex size-10 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <card.icon className="size-5" />
                </span>
                <span className="font-mono text-xs text-muted-foreground/60">{card.step}</span>
              </div>
              <h3 className="mt-4 text-[17px] font-semibold tracking-tight">{card.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{card.body}</p>
              <ul className="mt-4 space-y-1.5 border-t border-border pt-4">
                {card.points.map((point) => (
                  <li key={point} className="flex items-center gap-2 text-[12px] text-foreground/80">
                    <Check className="size-3.5 text-primary" /> {point}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      {/* Features */}
      <section id="features" className="scroll-mt-24 border-y border-border bg-muted/20 py-20">
        <div className="section-shell">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="label-caps">Everything in one place</p>
              <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Serious project tools, without the enterprise drag
              </h2>
            </div>
            <p className="max-w-sm text-[13px] leading-relaxed text-muted-foreground">
              Every feature is backed by server-side authorization, validation and an audit trail. No dead
              buttons, no decorative dashboards.
            </p>
          </div>

          <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => (
              <div
                key={feature.title}
                className="rounded-lg border border-border bg-card p-5 transition-shadow hover:shadow-card"
              >
                <feature.icon className="size-5 text-primary" />
                <h3 className="mt-3 text-[14px] font-semibold tracking-tight">{feature.title}</h3>
                <p className="mt-1.5 text-[12px] leading-relaxed text-muted-foreground">{feature.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Task workflow */}
      <section className="section-shell py-20">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="label-caps">Task management</p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              A workflow that thinks about accountability
            </h2>
            <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-muted-foreground">
              Assignees update progress, tick checklist items, upload evidence and submit for review. Managers
              and reviewers approve, request changes or reject with a reason. A task never becomes officially
              complete until approval.
            </p>
            <div className="mt-6 flex flex-wrap gap-1.5">
              {PIPELINE.map((stage) => (
                <span
                  key={stage.label}
                  className="inline-flex items-center gap-1.5 rounded-[3px] border border-border bg-card px-2 py-1 text-[11px] font-medium"
                >
                  <span className={cn("size-1.5 rounded-full", stage.tone)} />
                  {stage.label}
                </span>
              ))}
            </div>
            <ul className="mt-6 space-y-2.5">
              {[
                "At least one assignee is required — up to 20 per task",
                "Evidence and submission notes stored with the review",
                "Previous review decisions preserved as history",
                "Overdue and blocked work surfaced everywhere",
              ].map((item) => (
                <li key={item} className="flex gap-2.5 text-[13px] text-foreground/85">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" /> {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-border bg-card p-5 shadow-card">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] text-muted-foreground">Design · Key screens · Task</p>
                <h3 className="mt-1 text-[15px] font-semibold">Checkout flow — responsive QA</h3>
              </div>
              <Badge variant="violet">Submitted</Badge>
            </div>
            <div className="mt-4 space-y-2">
              {[
                { text: "Desktop and tablet layouts reviewed", done: true },
                { text: "Error states and empty states covered", done: true },
                { text: "Evidence screenshots attached", done: true },
                { text: "Accessibility contrast check", done: false },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-2 rounded-[3px] bg-muted/40 px-2.5 py-2 text-[12px]">
                  <span
                    className={cn(
                      "flex size-4 items-center justify-center rounded-[3px] border",
                      item.done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"
                    )}
                  >
                    {item.done && <Check className="size-2.5" strokeWidth={3} />}
                  </span>
                  <span className={item.done ? "text-muted-foreground line-through" : ""}>{item.text}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-[4px] border border-border bg-muted/25 p-3">
              <p className="text-[11px] font-medium">Reviewer decision</p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                “Desktop is solid. Please add the contrast evidence before approval.”
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="rounded-[3px] bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  Changes requested
                </span>
                <span className="text-[10px] text-muted-foreground">Reviewer: Amara O. · 2h ago</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Collaboration + calendar */}
      <section className="border-y border-border bg-muted/20 py-20">
        <div className="section-shell grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center gap-2">
              <MessagesSquare className="size-5 text-primary" />
              <h3 className="text-[17px] font-semibold tracking-tight">Conversation stays with the work</h3>
            </div>
            <p className="mt-2 max-w-md text-[13px] leading-relaxed text-muted-foreground">
              Project-based messaging with replies, reactions, edits and read states — plus notifications that
              navigate directly to the task, phase or invoice.
            </p>
            <div className="mt-5 space-y-2.5">
              {[
                { name: "Amara", text: "Uploaded the revised wireframes to Design resources.", me: false },
                { name: "You", text: "Reviewing now — the new onboarding step looks much calmer.", me: true },
                { name: "Musa", text: "I’ll flag the API dependency in the Build phase today.", me: false },
              ].map((msg, i) => (
                <div key={i} className={cn("flex", msg.me && "justify-end")}>
                  <div
                    className={cn(
                      "max-w-[80%] rounded-[6px] px-3 py-2 text-[12px]",
                      msg.me ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"
                    )}
                  >
                    {!msg.me && <p className="mb-0.5 text-[10px] font-semibold opacity-70">{msg.name}</p>}
                    {msg.text}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[11px] text-muted-foreground">
              <Lock className="size-3.5" /> Visible only to project members
            </div>
          </div>

          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarRange className="size-5 text-primary" />
                <h3 className="text-[17px] font-semibold tracking-tight">A calendar with guardrails</h3>
              </div>
              <Badge variant="muted">February</Badge>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Date rules are validated on the client and server. Phases stay in the project window, batches stay
              inside phases, tasks stay inside batches — and PaceUp warns when a teammate is double-booked.
            </p>
            <div className="mt-5 grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
              {Array.from({ length: 7 }).map((_, i) => (
                <div key={i} className="rounded-[3px] border border-border p-1.5">
                  <span className="text-[10px] text-muted-foreground">{3 + i}</span>
                  {i === 1 && <div className="mt-1 rounded-[2px] bg-brand/15 px-1 py-0.5 text-[8px] text-brand">Task</div>}
                  {i === 3 && (
                    <div className="mt-1 rounded-[2px] bg-violet-500/15 px-1 py-0.5 text-[8px] text-violet-600 dark:text-violet-300">
                      Review
                    </div>
                  )}
                  {i === 5 && (
                    <div className="mt-1 rounded-[2px] bg-amber-500/15 px-1 py-0.5 text-[8px] text-amber-700 dark:text-amber-300">
                      Due
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3 rounded-[4px] bg-amber-500/8 px-3 py-2 text-[11px]">
              <Timer className="size-4 shrink-0 text-amber-600" />
              <span className="text-muted-foreground">
                <span className="font-medium text-foreground">Schedule conflict:</span> Musa is assigned to two
                overlapping tasks on Feb 14.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* AI */}
      <section id="ai" className="scroll-mt-24 section-shell py-20">
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
          <div className="grid lg:grid-cols-2">
            <div className="p-8 lg:p-10">
              <Badge variant="default" className="gap-1">
                <BrainCircuit className="size-3" /> Gemini AI
              </Badge>
              <h2 className="mt-4 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                An assistant that respects your plan
              </h2>
              <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-muted-foreground">
                Generate project descriptions, objectives, deliverables, phases, tasks and acceptance criteria.
                Analyze risks, progress and blockers. Or draft a professional CV from verified, approved work.
              </p>
              <ul className="mt-6 grid gap-2 sm:grid-cols-2">
                {[
                  "Respects project and parent dates",
                  "Shows reasoning before applying",
                  "Never changes dates or assignments silently",
                  "Quotas and usage tracking per account",
                ].map((item) => (
                  <li key={item} className="flex gap-2 text-[12px] text-foreground/85">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-primary" /> {item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 flex items-center gap-2 text-[11px] text-muted-foreground">
                <Lock className="size-3.5" /> API keys stay on the server. Every suggestion needs your explicit
                confirmation.
              </p>
            </div>
            <div className="border-t border-border bg-muted/30 p-6 lg:border-l lg:border-t-0 lg:p-8">
              <div className="rounded-lg border border-border bg-card p-4 shadow-card">
                <div className="flex items-center gap-2">
                  <Sparkles className="size-4 text-primary" />
                  <p className="text-[12px] font-semibold">AI planning assistant</p>
                  <Badge variant="muted" className="ml-auto text-[10px]">Preview</Badge>
                </div>
                <div className="mt-3 rounded-[4px] border border-border bg-muted/30 p-3 text-[11px] leading-relaxed">
                  Generate 4 phase-level batches for a 10-week website redesign. Keep work inside the project
                  date window and flag dependencies.
                </div>
                <div className="mt-3 space-y-2">
                  {[
                    { tone: "bg-brand", title: "Discovery · 2 weeks", sub: "Research, interviews, content inventory" },
                    { tone: "bg-violet-500", title: "Design · 3 weeks", sub: "Design system, key screens, prototype" },
                    { tone: "bg-emerald-500", title: "Build · 4 weeks", sub: "Foundations, pages, integrations" },
                    { tone: "bg-amber-500", title: "Launch · 1 week", sub: "QA, accessibility, release" },
                  ].map((row) => (
                    <div key={row.title} className="flex items-start gap-2 rounded-[4px] border border-border px-2.5 py-2">
                      <span className={cn("mt-1 size-1.5 rounded-full", row.tone)} />
                      <div>
                        <p className="text-[11px] font-medium">{row.title}</p>
                        <p className="text-[10px] text-muted-foreground">{row.sub}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
                  <span className="text-[10px] text-muted-foreground">2 AI assists left this month</span>
                  <span className="rounded-[3px] bg-primary px-2.5 py-1 text-[10px] font-medium text-primary-foreground">
                    Apply with confirmation
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Storage */}
      <section className="border-y border-border bg-muted/20 py-20">
        <div className="section-shell grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="label-caps">Resources & storage</p>
            <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Pay for the storage you use — not an unlimited promise
            </h2>
            <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-muted-foreground">
              Every uploaded file is authorized on the server, verified after upload and counted against the
              billing owner’s allowance. Storage packages are independent from platform plans, so you can scale
              media without changing everything else.
            </p>
            <div className="mt-6 grid gap-2 sm:grid-cols-2">
              {[
                { icon: HardDrive, text: "Signed uploads — no exposed secrets" },
                { icon: CloudUpload, text: "Capacity checks before upload" },
                { icon: ShieldCheck, text: "Access-controlled downloads" },
                { icon: BarChart3, text: "Usage warnings at 80 / 90 / 100%" },
              ].map((item) => (
                <div key={item.text} className="flex items-center gap-2 rounded-[4px] border border-border bg-card px-3 py-2 text-[12px]">
                  <item.icon className="size-4 text-primary" /> {item.text}
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-card p-6 shadow-card">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <HardDrive className="size-4 text-primary" />
                <p className="text-[13px] font-semibold">Media storage</p>
              </div>
              <Badge variant="warning">80% used</Badge>
            </div>
            <div className="mt-4 flex items-end justify-between">
              <p className="text-3xl font-semibold tracking-tight">820 MB</p>
              <p className="text-[12px] text-muted-foreground">of 1 GB</p>
            </div>
            <Progress value={80} className="mt-3 h-2" indicatorClassName="bg-amber-500" />
            <p className="mt-2 text-[11px] text-muted-foreground">
              Upgrade or delete files before the allowance is reached. Nothing is silently charged.
            </p>
            <div className="mt-5 divide-y divide-border rounded-md border border-border">
              {[
                ["Design", "312 MB"],
                ["Documents", "286 MB"],
                ["Video", "222 MB"],
              ].map(([label, size]) => (
                <div key={label} className="flex items-center justify-between px-3 py-2 text-[12px]">
                  <span className="text-muted-foreground">{label}</span>
                  <span className="font-medium">{size}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
              <CheckCircle2 className="size-3.5 text-emerald-600" /> Verified against provider usage
            </div>
          </div>
        </div>
      </section>

      {/* Global */}
      <section className="section-shell grid gap-10 py-20 lg:grid-cols-[1fr_1.1fr] lg:items-center">
        <div>
          <p className="label-caps">International by design</p>
          <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Built for teams across borders
          </h2>
          <p className="mt-3 max-w-lg text-[14px] leading-relaxed text-muted-foreground">
            Country and time zone are part of every profile. Projects carry their own time zone, dates are
            validated consistently, and the admin dashboard aggregates usage by country and continent — never
            individual live locations.
          </p>
          <div className="mt-5 flex flex-wrap gap-1.5">
            {[
              "Cameroon",
              "Nigeria",
              "Ghana",
              "Kenya",
              "South Africa",
              "France",
              "Germany",
              "United Kingdom",
              "United States",
              "Canada",
              "Brazil",
              "India",
              "Singapore",
              "Australia",
              "+ more",
            ].map((country) => (
              <span
                key={country}
                className="rounded-[3px] border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground"
              >
                {country}
              </span>
            ))}
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { icon: Globe2, title: "Country & time zone", body: "Profiles, projects and calendars understand where your team works." },
            { icon: Users, title: "Mixed-role teams", body: "Owners, managers, leads, reviewers, contributors and viewers in one project." },
            { icon: BarChart3, title: "Aggregate admin insight", body: "Country and continent distributions without tracking precise user locations." },
            { icon: ShieldCheck, title: "Privacy controls", body: "Profile visibility and portfolio sharing you can review, hide or revoke." },
          ].map((item) => (
            <div key={item.title} className="rounded-lg border border-border bg-card p-5">
              <item.icon className="size-4 text-primary" />
              <p className="mt-2 text-[13px] font-semibold">{item.title}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{item.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section id="pricing" className="scroll-mt-24 border-y border-border bg-muted/20 py-20">
        <div className="section-shell">
          <div className="mb-10 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className="label-caps">Pricing</p>
              <h2 className="mt-2 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Start free. Upgrade when the work grows.
              </h2>
              <p className="mt-3 text-[14px] text-muted-foreground">
                Plans {premium ? `from ${premium.priceAnnualCents > 0 ? "a monthly or annual option" : "$0"}` : ""} and
                storage packages configured in the platform admin. No surprise overage charges.
              </p>
            </div>
            <Button asChild variant="outline">
              <Link href="/pricing">
                Compare all plans <ArrowRight />
              </Link>
            </Button>
          </div>
          <PricingCards plans={plans} packages={packages} user={user} compact />
          <p className="mt-6 text-[11px] leading-relaxed text-muted-foreground">
            Payment provider availability and currencies vary by country and merchant approval. Recurring
            mobile-money billing is only offered where the provider supports it — otherwise renewal is manual.
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 section-shell py-20">
        <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
          <div>
            <p className="label-caps">FAQ</p>
            <h2 className="mt-2 text-3xl font-semibold tracking-tight">Questions, answered honestly</h2>
            <p className="mt-3 text-[14px] text-muted-foreground">
              Still unsure? <Link href="/contact" className="font-medium text-primary underline underline-offset-4">Contact support</Link>{" "}
              and we will give you a direct answer.
            </p>
          </div>
          <Faq />
        </div>
      </section>

      {/* CTA */}
      <section className="border-t border-border">
        <div className="section-shell py-16">
          <div className="relative overflow-hidden rounded-xl border border-primary/20 bg-primary px-6 py-12 text-center text-primary-foreground sm:px-12">
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 20% 20%, white 1px, transparent 1px), radial-gradient(circle at 80% 60%, white 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
              aria-hidden
            />
            <div className="relative">
              <img
                src="/brand/paceup-icon-192.png"
                alt=""
                width={52}
                height={52}
                className="mx-auto rounded-[10px] shadow-lg"
              />
              <h2 className="mt-5 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
                Ready to move at a better pace?
              </h2>
              <p className="mx-auto mt-2 max-w-xl text-[14px] text-primary-foreground/80">
                Create your first project in minutes. Invite your team, assign the work and approve it with
                confidence.
              </p>
              <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
                <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90">
                  <Link href={user ? "/app" : "/register"}>
                    {user ? "Open console" : "Create free account"} <ArrowRight />
                  </Link>
                </Button>
                <Button
                  asChild
                  size="lg"
                  variant="outline"
                  className="border-white/30 bg-transparent text-white hover:bg-white/10 hover:text-white"
                >
                  <Link href="/pricing">View pricing</Link>
                </Button>
              </div>
              <p className="mt-4 text-[11px] text-primary-foreground/60">
                Free plan · 2 projects · 20 MB storage · No card required
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
