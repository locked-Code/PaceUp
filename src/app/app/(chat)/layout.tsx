import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, MessagesSquare } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { UserAvatar } from "@/components/ui/avatar";

export const metadata: Metadata = {
  title: "Chat",
  robots: { index: false, follow: false },
};

export default async function ChatLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-card px-3 py-2">
        <div className="flex items-center gap-3">
          <Link
            href="/app"
            className="inline-flex items-center gap-1.5 rounded-[4px] border border-border px-2 py-1 text-[12px] font-medium hover:bg-muted"
          >
            <ArrowLeft className="size-3.5" /> Back to app
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
            <MessagesSquare className="size-4" /> Messages
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="hidden text-[12px] text-muted-foreground sm:inline">{user.name}</span>
          <UserAvatar src={user.avatarUrl} name={user.name} size={26} />
        </div>
      </header>
      <div className="min-h-0 flex-1">{children}</div>
    </div>
  );
}
