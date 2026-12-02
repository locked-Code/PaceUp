import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth/session";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { SponsorCard } from "@/components/app/sponsor-card";
import { getPlatformSettings } from "@/server/services/admin";
import { getFxSnapshot } from "@/server/services/fx";
import { CURRENCY_STORAGE_KEY, CurrencyProvider } from "@/lib/currency-context";
import { DEFAULT_CURRENCY, isSupportedCurrency } from "@/lib/currency";
import { buildPublicIndex } from "@/lib/public-search";
import { ensureDefaults } from "@/lib/bootstrap";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  await ensureDefaults();
  const [user, platform, fx, cookieStore] = await Promise.all([
    getCurrentUser(),
    getPlatformSettings(),
    getFxSnapshot(),
    cookies(),
  ]);
  const cookieCurrency = cookieStore.get(CURRENCY_STORAGE_KEY)?.value;
  const initialCurrency =
    cookieCurrency && isSupportedCurrency(cookieCurrency) ? cookieCurrency : DEFAULT_CURRENCY;

  return (
    <CurrencyProvider initial={fx} initialCurrency={initialCurrency}>
      <div className="flex min-h-dvh flex-col">
        <SiteHeader user={user ? { name: user.name } : null} searchIndex={buildPublicIndex()} />
        <main id="main" className="flex-1">
          {children}
        </main>
        <div className="section-shell pb-10">
          <SponsorCard settings={platform} />
        </div>
        <SiteFooter />
      </div>
    </CurrencyProvider>
  );
}
