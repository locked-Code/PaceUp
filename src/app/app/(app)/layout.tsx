import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { unreadNotificationCount } from "@/server/services/notifications";
import { getEntitlements } from "@/server/entitlements";
import { AppShell } from "@/components/app/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.phoneVerified) redirect("/verify-phone");
  if (!user.onboardingComplete) redirect("/onboarding");

  const [unread, ctx] = await Promise.all([unreadNotificationCount(user.id), getEntitlements(user)]);

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        avatarUrl: user.avatarUrl,
        role: user.role,
        planName: ctx.plan.name,
      }}
      unread={unread}
    >
      {children}
    </AppShell>
  );
}
