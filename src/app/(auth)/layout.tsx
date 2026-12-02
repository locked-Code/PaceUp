import Link from "next/link";
import type { Metadata } from "next";
import { ArrowLeft, CheckCircle2, Gauge, ShieldCheck, Users } from "lucide-react";
import { Logo } from "@/components/brand/logo";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

const POINTS = [
  { icon: ShieldCheck, text: "Server-verified permissions and approvals" },
  { icon: Gauge, text: "A consistent phase → batch → task rhythm" },
  { icon: Users, text: "Roles for owners, managers, leads and reviewers" },
  { icon: CheckCircle2, text: "Work is only complete after review approval" },
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-[#001133] p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          className="absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
          aria-hidden
        />
        <div
          className="absolute -right-32 top-1/4 size-[540px] rounded-full bg-brand/40 blur-[120px]"
          aria-hidden
        />
        <div className="relative">
          <Logo size={40} wordmarkClassName="text-white" href="/" />
        </div>
        <div className="relative max-w-md">
          <h2 className="text-balance text-[34px] font-semibold leading-tight tracking-[-0.03em]">
            Your project’s steady pace starts here.
          </h2>
          <p className="mt-3 text-[14px] leading-relaxed text-white/65">
            Plan the work, coordinate the team and prove the outcome — with the guardrails that keep
            international projects honest.
          </p>
          <ul className="mt-8 space-y-3">
            {POINTS.map((point) => (
              <li key={point.text} className="flex items-center gap-3 text-[13px] text-white/80">
                <span className="flex size-7 items-center justify-center rounded-[4px] bg-white/10">
                  <point.icon className="size-3.5" />
                </span>
                {point.text}
              </li>
            ))}
          </ul>
        </div>
        <div className="relative flex items-center gap-3 rounded-lg border border-white/10 bg-white/[0.04] p-4 backdrop-blur">
          <img src="/brand/paceup-icon-192.png" alt="" width={40} height={40} className="rounded-[9px]" />
          <div>
            <p className="text-[12px] font-medium">Free plan · 7-day trial</p>
            <p className="text-[11px] text-white/50">2 projects · 20 MB storage · No card required</p>
          </div>
        </div>
      </div>

      <div className="flex min-h-dvh flex-col bg-background">
        <div className="flex items-center justify-between px-5 py-4 sm:px-8">
          <div className="lg:hidden">
            <Logo size={30} />
          </div>
          <Link
            href="/"
            className="ml-auto inline-flex items-center gap-1.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" /> Back to home
          </Link>
        </div>
        <main id="main" className="flex flex-1 items-center justify-center px-5 py-8 sm:px-8">
          <div className="w-full max-w-[400px]">{children}</div>
        </main>
        <div className="px-5 pb-5 text-center text-[11px] text-muted-foreground sm:px-8">
          <Link href="/docs" className="font-medium text-primary hover:text-foreground">Documentation</Link>
          <span className="px-1.5">·</span>
          <Link href="/legal/privacy" className="hover:text-foreground">Privacy</Link>
          <span className="px-1.5">·</span>
          <Link href="/legal/terms" className="hover:text-foreground">Terms</Link>
          <span className="px-1.5">·</span>
          <Link href="/legal/security" className="hover:text-foreground">Security</Link>
          <span className="px-1.5">·</span>
          <Link href="/legal/billing" className="hover:text-foreground">Billing</Link>
          <span className="px-1.5">·</span>
          <Link href="/legal/refunds" className="hover:text-foreground">Refunds</Link>
        </div>
      </div>
    </div>
  );
}
