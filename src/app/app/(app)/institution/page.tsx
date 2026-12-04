import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { getInstitutionDashboard } from "@/server/services/institutions";
import { getOrganizationForUser } from "@/server/services/organizations";
import { getInstitutionGeography } from "@/server/services/geography";
import { InstitutionView } from "@/components/app/institution-view";

export const metadata: Metadata = {
  title: "Institution",
  description: "Cohorts, students, lecturers, invitations, random grouping and badges.",
};

export default async function InstitutionPage() {
  const user = await requireUser();
  const organization = await getOrganizationForUser(user);
  if (organization) redirect("/app/organization");
  const dashboard = await getInstitutionDashboard(user);
  const geography = dashboard?.isManager ? await getInstitutionGeography(dashboard.org.id) : null;
  return <InstitutionView dashboard={dashboard} geography={geography} selfCountry={user.country} />;
}
