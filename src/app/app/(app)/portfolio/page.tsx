import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getPortfolioData } from "@/server/services/portfolio";
import { PageHeader } from "@/components/ui/empty-state";
import { PortfolioView } from "@/components/app/portfolio-view";

export const metadata: Metadata = { title: "Portfolio" };

export default async function PortfolioPage() {
  const user = await requireUser();
  const data = await getPortfolioData(user);
  const appUrl = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return (
    <div className="space-y-5">
      <PageHeader
        title="Portfolio"
        description="Your work showcase, assembled automatically from projects you belong to. Share it with a private link you control."
      />
      <PortfolioView data={data} appUrl={appUrl} ownerName={user.name} ownerEmail={user.email ?? null} />
    </div>
  );
}
