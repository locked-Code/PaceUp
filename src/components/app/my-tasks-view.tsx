"use client";

import * as React from "react";
import Link from "next/link";
import { ListChecks, Search, ShieldCheck } from "lucide-react";
import type { MyWorkData } from "@/server/services/dashboard";
import { TASK_STATUS_META, TASK_STATUSES } from "@/lib/constants";
import { formatDate, isOverdue, relativeDayLabel } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/controls";
import { PriorityBadge, TaskStatusBadge } from "@/components/app/status-badges";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type Scope = "assigned" | "review" | "submitted" | "all";

const SCOPES: { key: Scope; label: string; count: (data: MyWorkData) => number }[] = [
  { key: "assigned", label: "Assigned to me", count: (d) => d.counts.assigned },
  { key: "review", label: "Waiting on my review", count: (d) => d.counts.review },
  { key: "submitted", label: "My submissions", count: (d) => d.counts.submitted },
  { key: "all", label: "Everything", count: (d) => d.rows.length },
];

export function MyTasksView({ data }: { data: MyWorkData }) {
  const [scope, setScope] = React.useState<Scope>("assigned");
  const [status, setStatus] = React.useState("all");
  const [projectId, setProjectId] = React.useState("all");
  const [search, setSearch] = React.useState("");

  const rows = React.useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.rows.filter((task) => {
      if (scope === "assigned" && !(task.assignedToMe && !["approved", "cancelled"].includes(task.status))) return false;
      if (scope === "review" && !task.reviewable) return false;
      if (scope === "submitted" && !task.submittedByMe) return false;
      if (status !== "all" && task.status !== status) return false;
      if (projectId !== "all" && task.projectId !== projectId) return false;
      if (needle) {
        const haystack = `${task.title} ${task.projectTitle} ${task.phaseTitle} ${task.batchTitle}`.toLowerCase();
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [data.rows, scope, status, projectId, search]);

  return (
    <div className="space-y-4">
      <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-[4px] border border-border bg-muted/60 p-0.5">
        {SCOPES.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setScope(item.key)}
            className={cn(
              "whitespace-nowrap rounded-[3px] px-3 py-1.5 text-[12.5px] font-medium transition-colors",
              scope === item.key
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
            aria-pressed={scope === item.key}
          >
            {item.label}
            <span className="ml-1.5 text-[10px] tabular-nums text-muted-foreground">{item.count(data)}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tasks, projects, phases…"
            className="h-8 pl-8 text-[12px]"
            aria-label="Search my work"
          />
        </div>
        <Select value={projectId} onValueChange={setProjectId}>
          <SelectTrigger className="h-8 w-[190px] text-[12px]">
            <SelectValue placeholder="All projects" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All projects</SelectItem>
            {data.projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 w-[170px] text-[12px]">
            <SelectValue placeholder="Any status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any status</SelectItem>
            {TASK_STATUSES.map((s) => (
              <SelectItem key={s} value={s}>
                {TASK_STATUS_META[s].label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          icon={scope === "review" ? <ShieldCheck className="size-5" /> : <ListChecks className="size-5" />}
          title={scope === "review" ? "Nothing waiting on your review" : "No work matches these filters"}
          description={
            scope === "review"
              ? "Submitted tasks needing your decision will appear here."
              : "Try clearing the search or filters, or open a project to pick up work."
          }
        />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Task</TableHead>
                <TableHead className="hidden md:table-cell">Project</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden sm:table-cell">Priority</TableHead>
                <TableHead>Due</TableHead>
                <TableHead className="hidden lg:table-cell">Progress</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((task) => {
                const late = isOverdue(task.dueDate, task.status);
                return (
                  <TableRow key={task.id} className="cursor-pointer">
                    <TableCell>
                      <Link
                        href={`/app/projects/${task.projectId}?tab=tasks&task=${task.id}`}
                        className="block min-w-0"
                      >
                        <span className="block truncate text-[13px] font-medium">{task.title}</span>
                        <span className="block truncate text-[11px] text-muted-foreground">
                          {task.phaseTitle} · {task.batchTitle}
                          {task.reviewable && (
                            <Badge variant="violet" className="ml-1.5">
                              Review
                            </Badge>
                          )}
                          {task.submittedByMe && task.status === "submitted" && (
                            <Badge variant="info" className="ml-1.5">
                              Submitted
                            </Badge>
                          )}
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <span className="inline-flex items-center gap-1.5 text-[12px]">
                        <span
                          className="size-2 rounded-[2px]"
                          style={{ backgroundColor: task.projectAccent }}
                          aria-hidden
                        />
                        <span className="max-w-[150px] truncate">{task.projectTitle}</span>
                      </span>
                    </TableCell>
                    <TableCell>
                      <TaskStatusBadge status={task.status} />
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <PriorityBadge priority={task.priority} />
                    </TableCell>
                    <TableCell>
                      <span className={cn("whitespace-nowrap text-[12px]", late && "text-red-600 dark:text-red-400")}>
                        {formatDate(task.dueDate, "MMM d")}
                        <span className="ml-1 text-[10px] text-muted-foreground">{relativeDayLabel(task.dueDate)}</span>
                      </span>
                    </TableCell>
                    <TableCell className="hidden lg:table-cell">
                      <div className="flex items-center gap-2">
                        <Progress value={task.progress} className="h-1.5 w-20" />
                        <span className="text-[11px] tabular-nums text-muted-foreground">{task.progress}%</span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
