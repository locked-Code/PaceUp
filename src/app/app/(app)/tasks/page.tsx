import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getMyWork } from "@/server/services/dashboard";
import { PageHeader } from "@/components/ui/empty-state";
import { MyTasksView } from "@/components/app/my-tasks-view";

export const metadata: Metadata = { title: "My work" };

export default async function TasksPage() {
  const user = await requireUser();
  const data = await getMyWork(user);
  return (
    <div className="space-y-5">
      <PageHeader
        title="My work"
        description="Every task assigned to you, waiting on your review, or submitted by you — across all your projects."
      />
      <MyTasksView data={data} />
    </div>
  );
}
