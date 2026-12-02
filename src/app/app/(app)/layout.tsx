import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireUser } from "@/lib/auth/session";
import { unreadNotificationCount } from "@/server/services/notifications";
import { getEntitlements, testUnlockAll } from "@/server/entitlements";
import { runBillingMaintenance } from "@/server/services/billing";
import { AppShell } from "@/components/app/app-shell";
import { getAdminAccess } from "@/server/admin-access";
import { getFxSnapshot } from "@/server/services/fx";
import { geminiConfigured } from "@/server/services/ai";
import { getPlatformSettings } from "@/server/services/admin";
import { CURRENCY_STORAGE_KEY, CurrencyProvider } from "@/lib/currency-context";
import { DEFAULT_CURRENCY, isSupportedCurrency } from "@/lib/currency";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!user.onboardingComplete) redirect("/onboarding");

  const [unread, ctx, , access, fx, cookieStore, platform] = await Promise.all([
    unreadNotificationCount(user.id),
    getEntitlements(user),
    runBillingMaintenance(user.id),
    getAdminAccess(user),
    getFxSnapshot(),
    cookies(),
    getPlatformSettings(),
  ]);
  const cookieCurrency = cookieStore.get(CURRENCY_STORAGE_KEY)?.value;
  const initialCurrency =
    cookieCurrency && isSupportedCurrency(cookieCurrency) ? cookieCurrency : DEFAULT_CURRENCY;

  return (
    <CurrencyProvider initial={fx} initialCurrency={initialCurrency}>
      <AppShell
        user={{
          id: user.id,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl,
          role: user.role,
          planName: ctx.org ? "Organization" : ctx.plan.name,
          orgId: user.orgId ?? null,
          adminArea: access.superAdmin || Boolean(access.grant),
        }}
        unread={unread}
        hasPasscode={Boolean(user.passcodeHash)}
        passcodeScopes={user.passcodeScopes?.length ? user.passcodeScopes : ["app"]}
        passcodeRequired
        trialDaysLeft={ctx.trialDaysLeft}
        testUnlock={testUnlockAll()}
        assistant={{
          aiConfigured: geminiConfigured(),
          aiEnabled: platform.aiEnabled,
          aiUsed: ctx.aiUsedThisMonth,
          aiLimit: ctx.plan.limits.aiRequestsPerMonth,
        }}
      >
        {children}
      </AppShell>
    </CurrencyProvider>
  );
}
