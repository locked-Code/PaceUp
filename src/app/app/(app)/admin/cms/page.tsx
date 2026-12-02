import type { Metadata } from "next";
import { canManagePage, requireAdminPage } from "@/server/admin-access";
import { listSiteContent } from "@/server/services/cms";
import { PageHeader } from "@/components/ui/empty-state";
import { AdminCmsView } from "@/components/app/admin-cms-view";

export const metadata: Metadata = { title: "Admin · Site content" };

export default async function AdminCmsPage() {
  const { access } = await requireAdminPage("cms");
  const canManage = canManagePage(access, "cms");
  const entries = await listSiteContent();
  const editablePages = access.superAdmin || canManage ? ["*"] : [];
  const visible = access.superAdmin
    ? entries
    : entries.filter((entry) => access.contentPages.includes("*") || access.contentPages.includes(entry.page));
  return (
    <div className="space-y-4">
      <PageHeader
        title="Site content"
        description="Edit public copy without touching code. Drafts stay private until published, and business controls remain super-admin-only."
      />
      <AdminCmsView entries={visible} editablePages={editablePages} superAdmin={access.superAdmin} />
    </div>
  );
}