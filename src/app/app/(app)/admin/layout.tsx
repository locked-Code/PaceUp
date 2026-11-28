import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth/session";
import { Alert } from "@/components/ui/alert";
import { AdminNav } from "@/components/app/admin-nav";

export const metadata: Metadata = { title: "Super admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <p className="label-caps">Super admin</p>
        <h1 className="page-title">Platform control room</h1>
        <p className="page-subtitle">
          Aggregated platform metrics, user administration, audit trail, and pricing oversight. Individual user
          locations are never exposed here — only country-level aggregates.
        </p>
      </div>
      <Alert variant="warning">
        Every action on this page is recorded in the audit log. You are signed in with a super admin account — treat
        suspensions, role changes, and price edits as high-impact operations.
      </Alert>
      <AdminNav />
      {children}
    </div>
  );
}
