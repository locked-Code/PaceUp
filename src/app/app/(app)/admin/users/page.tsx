import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { listAdminUsers } from "@/server/services/admin";
import { listAdminAccounts } from "@/server/services/admin-accounts";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminUsersView } from "@/components/app/admin-users-view";
import { AdminAccountsPanel } from "@/components/app/admin-accounts-panel";
import { AdminReadOnly } from "@/components/app/admin-readonly";

export const metadata: Metadata = { title: "Admin · Users" };

export default async function AdminUsersPage() {
  const { user: admin, access } = await requireAdminPage("users");
  const canManage = canManagePage(access, "users");
  const [rows, accounts] = await Promise.all([
    listAdminUsers({}),
    access.superAdmin ? listAdminAccounts() : Promise.resolve([]),
  ]);
  return (
    <div className="space-y-4">
      <PageHeader
        title="Users"
        description="Search members, review platform roles, and suspend or restore accounts with a written reason. Actions are limited to the newest 200 accounts."
      />
      {access.superAdmin && <AdminAccountsPanel accounts={accounts} currentUserId={admin.id} />}
      {!canManage && <AdminReadOnly area="user administration" />}
      <div className={canManage ? undefined : "pointer-events-none select-none opacity-70"} aria-disabled={!canManage}>
        <AdminUsersView rows={rows} currentUserId={admin.id} canManageRoles={access.superAdmin} />
      </div>
    </div>
  );
}
