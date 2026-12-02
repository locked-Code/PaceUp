import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { listPersonalTodos } from "@/server/services/todos";
import { PageHeader } from "@/components/ui/empty-state";
import { PersonalTodosView } from "@/components/app/personal-todos-view";

export const metadata: Metadata = { title: "To-dos" };

export default async function TodosPage() {
  const user = await requireUser();
  const todos = await listPersonalTodos(user);
  return (
    <div className="space-y-5">
      <PageHeader
        title="My to-dos"
        description="Private reminders with optional links. They never appear to teammates, but they do show on your calendar with a clash warning when they overlap a task."
      />
      <PersonalTodosView todos={todos} />
    </div>
  );
}
