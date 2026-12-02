import type { Metadata } from "next";
import { requireAdminArea } from "@/server/admin-access";
import { Alert } from "@/components/ui/alert";
import { AdminNav } from "@/components/app/admin-nav";

export const metadata: Metadata = { title: "Super admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { access } = await requireAdminArea();
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="label-caps">{access.superAdmin ? "Super admin" : "Assistant admin"}</p>
        <h1 className="page-title">Platform control room</h1>
        <p className="page-subtitle">
          {access.superAdmin
            ? "Aggregated platform metrics, user administration, audit trail, content, money flow and pricing oversight. Individual user locations are never exposed here — only country-level aggregates."
            : "Your assistant permissions decide which pages you can open and whether you can edit. Unticked pages stay hidden; every action you take is audited."}
        </p>
      </div>
      <Alert variant="warning">
        Every action on this page is recorded in the audit log. Treat suspensions, role changes, content changes and
        price edits as high-impact operations.
      </Alert>
      <AdminNav superAdmin={access.superAdmin} pages={access.pages} />
      {children}
    </div>
  );
}