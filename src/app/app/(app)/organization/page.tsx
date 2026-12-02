import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getOrganizationDashboard, orgPricing } from "@/server/services/organizations";
import { OrganizationView } from "@/components/app/organization-view";

export const metadata: Metadata = {
  title: "Organization",
  description: "Organization plan, seats, members, supervisors and join codes.",
};

export default async function OrganizationPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const [dashboard, pricing] = await Promise.all([getOrganizationDashboard(user), orgPricing()]);
  return (
    <OrganizationView
      dashboard={dashboard}
      pricing={pricing ?? null}
      initialCode={(params.code ?? "").toUpperCase().slice(0, 8)}
      userId={user.id}
    />
  );
}