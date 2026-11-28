import type { ActivityEvent } from "@/lib/types";
import { formatDateTime, groupBy } from "@/lib/utils";

export function ActivityView({ events, projectId }: { events: ActivityEvent[]; projectId: string }) {
  void projectId;
  const grouped = groupBy(events, (event) => event.createdAt.slice(0, 10));
  const days = Object.keys(grouped).sort((a, b) => b.localeCompare(a));

  if (!events.length) {
    return <p className="rounded-lg border border-dashed border-border px-4 py-10 text-center text-[13px] text-muted-foreground">No activity recorded yet.</p>;
  }

  return (
    <div className="space-y-5">
      {days.map((day) => (
        <section key={day} className="space-y-2">
          <h2 className="label-caps">{formatDateTime(`${day}T00:00:00.000Z`).split(" at")[0]}</h2>
          <ol className="relative space-y-2 border-l border-border pl-4">
            {grouped[day].map((event) => (
              <li key={event.id} className="relative">
                <span className="absolute -left-[21px] top-1.5 size-2 rounded-full border-2 border-background bg-primary/70" />
                <p className="text-[13px] leading-5">{event.summary}</p>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  {event.type} · {formatDateTime(event.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      ))}
      <p className="text-[11px] text-muted-foreground">
        Activity is append-only for the project. Platform-level audit logs record privileged actions separately.
      </p>
    </div>
  );
}
