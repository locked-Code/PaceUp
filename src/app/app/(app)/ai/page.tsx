import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { PlatformSettings, Project, ProjectMember } from "@/lib/types";
import { AI_FEATURES } from "@/lib/ai";
import { getEntitlements } from "@/server/entitlements";
import { geminiConfigured } from "@/server/services/ai";
import { PageHeader } from "@/components/ui/empty-state";
import { AiStudioView } from "@/components/app/ai-studio-view";

export const metadata: Metadata = { title: "AI studio" };

export default async function AiPage() {
  const user = await requireUser();
  const db = getStore();
  const [ctx, memberships, projects, settings] = await Promise.all([
    getEntitlements(user),
    db.collection<ProjectMember>("project_members").find({ where: { userId: user.id, status: "active" } }),
    db.collection<Project>("projects").find(),
    db.collection<PlatformSettings>("platform_settings").get("platform"),
  ]);
  const projectIds = new Set(memberships.map((m) => m.projectId));
  const visible = projects.filter((p) => projectIds.has(p.id) && p.status !== "archived");

  return (
    <div className="space-y-5">
      <PageHeader
        title="AI studio"
        description="Drafts, checklists and summaries grounded in your project data. Advisory only — a person always decides what to apply."
      />
      <AiStudioView
        features={AI_FEATURES}
        projects={visible.map((p) => ({ id: p.id, title: p.title }))}
        used={ctx.aiUsedThisMonth}
        limit={ctx.plan.limits.aiRequestsPerMonth}
        configured={geminiConfigured()}
        aiEnabled={settings?.aiEnabled ?? true}
      />
    </div>
  );
}
