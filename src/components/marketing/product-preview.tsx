import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock3,
  LayoutGrid,
  MessageSquare,
  Paperclip,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/controls";
import { UserAvatar } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const navItems = [
  { icon: LayoutGrid, label: "Overview", active: true },
  { icon: CalendarDays, label: "Calendar" },
  { icon: Users, label: "Team" },
  { icon: MessageSquare, label: "Messages" },
];

const phases = [
  {
    name: "Discovery",
    window: "Jan 06 → Jan 24",
    progress: 100,
    tone: "bg-emerald-500",
    batches: [
      { name: "Research", tasks: 8, done: 8 },
      { name: "Stakeholder interviews", tasks: 6, done: 6 },
    ],
  },
  {
    name: "Design",
    window: "Jan 27 → Feb 21",
    progress: 72,
    tone: "bg-brand",
    batches: [
      { name: "Design system", tasks: 12, done: 10 },
      { name: "Key screens", tasks: 9, done: 5 },
    ],
  },
  {
    name: "Build",
    window: "Feb 24 → Apr 04",
    progress: 24,
    tone: "bg-violet-500",
    batches: [
      { name: "API foundations", tasks: 14, done: 4 },
      { name: "Web app", tasks: 21, done: 4 },
    ],
  },
];

const reviewQueue = [
  { title: "Checkout flow — responsive QA", due: "Due today", priority: "High", tone: "text-amber-600" },
  { title: "Homepage hero animation", due: "Due in 2 days", priority: "Medium", tone: "text-sky-600" },
  { title: "Account settings empty states", due: "Due Fri", priority: "Low", tone: "text-slate-500" },
];

export function ProductPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-x-6 -top-6 bottom-10 rounded-[20px] bg-gradient-to-b from-primary/15 via-transparent to-transparent blur-2xl" />
      <div className="relative overflow-hidden rounded-xl border border-border bg-card shadow-pop">
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3 py-2">
          <div className="flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-red-400/80" />
            <span className="size-2 rounded-full bg-amber-400/80" />
            <span className="size-2 rounded-full bg-emerald-400/80" />
          </div>
          <div className="hidden rounded-[3px] border border-border bg-card px-2 py-0.5 text-[10px] text-muted-foreground sm:block">
            app.paceup.com/projects/website-redesign
          </div>
          <Badge variant="success" className="gap-1">
            <span className="size-1.5 rounded-full bg-emerald-500" /> Live
          </Badge>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-[176px_1fr]">
          <aside className="hidden border-r border-border bg-muted/20 p-3 md:block">
            <div className="mb-4 flex items-center gap-2 px-1">
              <img src="/brand/paceup-icon-64.png" alt="" width={22} height={22} className="rounded-[5px]" />
              <span className="text-[13px] font-semibold">PaceUp</span>
            </div>
            <div className="space-y-0.5">
              {navItems.map((item) => (
                <div
                  key={item.label}
                  className={cn(
                    "flex items-center gap-2 rounded-[3px] px-2 py-1.5 text-[11px]",
                    item.active ? "bg-accent text-accent-foreground" : "text-muted-foreground"
                  )}
                >
                  <item.icon className="size-3.5" />
                  {item.label}
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-[4px] border border-border bg-card p-2.5">
              <div className="flex items-center gap-1.5 text-[10px] font-medium">
                <Sparkles className="size-3 text-primary" /> AI copilot
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                Draft missing acceptance criteria for 3 tasks.
              </p>
              <div className="mt-2 rounded-[3px] bg-primary px-2 py-1 text-center text-[10px] font-medium text-primary-foreground">
                Review suggestion
              </div>
            </div>
          </aside>

          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-semibold tracking-tight">Website redesign</h3>
                  <Badge variant="success">Active</Badge>
                </div>
                <p className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" /> 12 members
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="size-3" /> Jan 06 → Apr 04
                  </span>
                </p>
              </div>
              <div className="flex -space-x-1.5">
                {["Ava Chen", "Musa Bello", "Lina Roth", "Diego Silva"].map((name) => (
                  <UserAvatar key={name} name={name} size={24} className="ring-2 ring-card" />
                ))}
                <div className="flex size-6 items-center justify-center rounded-full border border-border bg-muted text-[9px] font-medium text-muted-foreground ring-2 ring-card">
                  +8
                </div>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_150px]">
              <div className="rounded-[5px] border border-border p-3">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-medium">Project progress</span>
                  <span className="text-muted-foreground">58%</span>
                </div>
                <Progress value={58} />
                <div className="mt-3 space-y-2">
                  {phases.map((phase) => (
                    <div key={phase.name} className="rounded-[4px] border border-border/70 bg-muted/15 p-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1.5 font-medium">
                          <span className={cn("size-1.5 rounded-full", phase.tone)} />
                          {phase.name}
                        </span>
                        <span className="text-muted-foreground">{phase.window}</span>
                      </div>
                      <div className="mt-1.5 space-y-1 pl-3">
                        {phase.batches.map((batch) => (
                          <div key={batch.name} className="flex items-center justify-between text-[10px] text-muted-foreground">
                            <span className="flex items-center gap-1">
                              <Circle className="size-2" /> {batch.name}
                            </span>
                            <span>
                              {batch.done}/{batch.tasks}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <div className="rounded-[5px] border border-border p-2.5">
                  <p className="flex items-center gap-1 text-[10px] font-semibold">
                    <Clock3 className="size-3 text-primary" /> Review queue
                  </p>
                  <div className="mt-2 space-y-2">
                    {reviewQueue.map((item) => (
                      <div key={item.title} className="rounded-[3px] bg-muted/40 p-1.5">
                        <p className="text-[10px] font-medium leading-snug">{item.title}</p>
                        <p className={cn("mt-0.5 text-[9px]", item.tone)}>
                          {item.due} · {item.priority}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-[5px] border border-border p-2.5">
                  <p className="flex items-center gap-1 text-[10px] font-semibold">
                    <Paperclip className="size-3" /> Storage
                  </p>
                  <Progress value={42} className="mt-2" />
                  <p className="mt-1 text-[9px] text-muted-foreground">420 MB of 1 GB used</p>
                </div>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-[5px] border border-border bg-muted/20 px-3 py-2">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              <p className="text-[10px] text-muted-foreground">
                Task approvals require reviewer sign-off — completed work stays traceable.
              </p>
              <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600">
                <CheckCircle2 className="size-3" /> Approved
              </span>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        Illustrative product interface with sample content.
      </p>
    </div>
  );
}
