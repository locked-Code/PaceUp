import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { listAdminUsers } from "@/server/services/admin";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminUsersView } from "@/components/app/admin-users-view";

export const metadata: Metadata = { title: "Admin · Users" };

export default async function AdminUsersPage() {
  const admin = await requireAdmin();
  const rows = await listAdminUsers({});
  return (
    <div className="space-y-4">
      <PageHeader
        title="Users"
        description="Search members, review platform roles, and suspend or restore accounts with a written reason. Actions are limited to the newest 200 accounts."
      />
      <AdminUsersView rows={rows} currentUserId={admin.id} />
    </div>
  );
}
