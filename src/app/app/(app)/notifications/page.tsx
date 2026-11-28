import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { listNotifications } from "@/server/services/notifications";
import { PageHeader } from "@/components/ui/empty-state";
import { NotificationList } from "@/components/app/notification-list";

export const metadata: Metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const user = await requireUser();
  const notifications = await listNotifications(user.id, 80);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notifications"
        description="Invitations, task reviews, mentions, storage warnings and billing updates. Each item links to the exact place it happened."
      />
      <NotificationList notifications={notifications} />
    </div>
  );
}
