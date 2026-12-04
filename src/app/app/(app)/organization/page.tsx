import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getOrganizationDashboard, orgPricing } from "@/server/services/organizations";
import { getInstitutionForUser } from "@/server/services/institutions";
import { getOrganizationGeography } from "@/server/services/geography";
import { getMentorshipOverview } from "@/server/services/mentorship";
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
  const institution = await getInstitutionForUser(user);
  if (institution) redirect("/app/institution");
  const params = await searchParams;
  const [dashboard, pricing, mentorship] = await Promise.all([
    getOrganizationDashboard(user),
    orgPricing(),
    getMentorshipOverview(user),
  ]);
  const geography = dashboard?.isManager ? await getOrganizationGeography(dashboard.org.id) : null;
  return (
    <OrganizationView
      dashboard={dashboard}
      pricing={pricing ?? null}
      initialCode={(params.code ?? "").toUpperCase().slice(0, 8)}
      userId={user.id}
      selfCountry={user.country}
      geography={geography}
      mentorship={mentorship}
    />
  );
}