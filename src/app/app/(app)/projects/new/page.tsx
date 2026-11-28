import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/empty-state";
import { ProjectForm } from "@/components/app/project-form";
import { getEntitlements } from "@/server/entitlements";
import { Alert } from "@/components/ui/alert";

export const metadata: Metadata = { title: "New project" };

export default async function NewProjectPage() {
  const user = await requireUser();
  const ctx = await getEntitlements(user);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <PageHeader
        eyebrow="New project"
        title="Set up your project"
        description="Define the goal, schedule and structure first. You can refine everything later, and activate the project when the plan is ready."
      />
      {ctx.plan.limits.projects <= 3 && (
        <Alert variant="info">
          Your {ctx.plan.name} plan allows up to {ctx.plan.limits.projects} projects. You can create more by upgrading
          from the billing page.
        </Alert>
      )}
      <ProjectForm defaultTimezone={user.timezone || "UTC"} />
    </div>
  );
}
