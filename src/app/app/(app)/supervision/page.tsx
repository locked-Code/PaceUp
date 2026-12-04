import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getSupervisionWorkspace } from "@/server/services/supervision";
import { SupervisionView } from "@/components/app/supervision-view";

export const metadata: Metadata = {
  title: "Supervision",
  description: "Supervision links, sessions, notes and acknowledgement.",
};

export default async function SupervisionPage() {
  const user = await requireUser();
  const workspace = await getSupervisionWorkspace(user);
  return <SupervisionView workspace={workspace} />;
}
