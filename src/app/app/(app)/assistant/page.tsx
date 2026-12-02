import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/empty-state";
import { AssistantRedeemForm } from "@/components/app/assistant-redeem-form";

export const metadata: Metadata = { title: "Assistant invitation" };

export default async function AssistantRedeemPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}) {
  await requireUser();
  const { code } = await searchParams;
  return (
    <div className="space-y-5">
      <PageHeader
        title="Assistant invitation"
        description="Activate the admin permissions the super admin assigned to your account. You will only see the pages and tools they ticked."
      />
      <AssistantRedeemForm initialCode={code ?? ""} />
    </div>
  );
}
