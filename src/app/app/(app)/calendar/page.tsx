import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { getGlobalCalendar } from "@/server/services/calendar";
import { PageHeader } from "@/components/ui/empty-state";
import { GlobalCalendarView } from "@/components/app/global-calendar-view";

export const metadata: Metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const user = await requireUser();
  const data = await getGlobalCalendar(user);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Calendar"
        description="Deadlines from every active project you belong to. Open a task to jump straight into its project."
      />
      <GlobalCalendarView data={data} currentUserId={user.id} />
    </div>
  );
}
