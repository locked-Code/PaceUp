import type { Metadata } from "next";
import { Mail, MessageSquare, ShieldCheck, Timer } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { SUPPORT_EMAIL } from "@/lib/constants";
import { ContactForm } from "@/components/marketing/contact-form";
import { PageHeader } from "@/components/ui/empty-state";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Contact",
  description:
    "Contact the PaceUp team about your account, billing, storage, privacy or security. Support replies within one business day.",
  path: "/contact",
  keywords: ["PaceUp support", "contact PaceUp", "billing help", "security report"],
});

export default async function ContactPage() {
  const user = await getCurrentUser();
  return (
    <div className="section-shell py-14">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <PageHeader
            eyebrow="Contact"
            title="Talk to a human"
            description="Send a message and we will reply by email. Billing and security reports are prioritized."
          />
          <div className="mt-8 space-y-3">
            {[
              { icon: Mail, title: "Email", body: SUPPORT_EMAIL },
              { icon: Timer, title: "Response window", body: "Typically within one business day, Monday to Friday." },
              {
                icon: ShieldCheck,
                title: "Security reports",
                body: "Include steps to reproduce and impact. Do not include real user data.",
              },
              {
                icon: MessageSquare,
                title: "Account-specific help",
                body: user ? "You are signed in — we can reference your account securely." : "Sign in first if the question is about your account.",
              },
            ].map((item) => (
              <div key={item.title} className="flex gap-3 rounded-lg border border-border bg-card p-4">
                <item.icon className="mt-0.5 size-4 shrink-0 text-primary" />
                <div>
                  <p className="text-[13px] font-medium">{item.title}</p>
                  <p className="mt-0.5 text-[12px] leading-relaxed text-muted-foreground">{item.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6 shadow-card sm:p-8">
          <ContactForm defaultName={user?.name ?? ""} defaultEmail={user?.email ?? ""} />
        </div>
      </div>
    </div>
  );
}
