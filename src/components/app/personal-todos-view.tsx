"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, CalendarClock, Check, ExternalLink, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { PersonalTodo } from "@/lib/types";
import { formatDate, isOverdue, timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/controls";
import { Field } from "@/components/ui/alert";
import { Input, Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty-state";
import { createTodoAction, deleteTodoAction, toggleTodoAction } from "@/server/actions/todos";

function today() {
  return new Date().toISOString().slice(0, 10);
}

function linksToText(links: string[]) {
  return links.join("\n");
}

export function PersonalTodosView({ todos }: { todos: PersonalTodo[] }) {
  const router = useRouter();
  const [title, setTitle] = React.useState("");
  const [links, setLinks] = React.useState("");
  const [startDate, setStartDate] = React.useState(today());
  const [startTime, setStartTime] = React.useState("09:00");
  const [dueDate, setDueDate] = React.useState("");
  const [dueTime, setDueTime] = React.useState("17:00");
  const [busy, setBusy] = React.useState<string | null>(null);
  const [clashes, setClashes] = React.useState<string[]>([]);

  const open = todos.filter((todo) => !todo.done);
  const done = todos.filter((todo) => todo.done).slice(-12).reverse();

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setBusy("create");
    const result = await createTodoAction({
      title,
      links: links
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      startDate,
      startTime,
      dueDate: dueDate || null,
      dueTime,
    });
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "To-do saved.");
    setClashes(result.data?.clashes ?? []);
    setTitle("");
    setLinks("");
    setDueDate("");
    router.refresh();
  }

  async function toggle(todo: PersonalTodo, next: boolean) {
    setBusy(`toggle:${todo.id}`);
    const result = await toggleTodoAction(todo.id, next);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Updated.");
      router.refresh();
    }
  }

  async function remove(todo: PersonalTodo) {
    if (!window.confirm(`Delete “${todo.title}”?`)) return;
    setBusy(`delete:${todo.id}`);
    const result = await deleteTodoAction(todo.id);
    setBusy(null);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success(result.message ?? "Deleted.");
      router.refresh();
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Plus className="size-4" /> New private to-do
          </CardTitle>
          <CardDescription>
            Only you can see this. Links are optional references (documents, sites, chats) — no files are uploaded. It
            appears on your calendar with a clash warning when it overlaps your tasks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={create} className="space-y-3">
            <Field label="Title" required>
              <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Call the supplier" required />
            </Field>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Start date" required>
                <Input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} required />
              </Field>
              <Field label="Start time" required>
                <Input type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} required />
              </Field>
              <Field label="End date" hint="Optional">
                <Input type="date" value={dueDate} min={startDate} onChange={(event) => setDueDate(event.target.value)} />
              </Field>
              <Field label="End time">
                <Input type="time" value={dueTime} onChange={(event) => setDueTime(event.target.value)} />
              </Field>
            </div>
            <Field label="Links" hint="One full URL per line, up to 8">
              <Textarea
                rows={3}
                value={links}
                onChange={(event) => setLinks(event.target.value)}
                placeholder={"https://docs.example.com/brief\nhttps://chat.example.com/thread"}
              />
            </Field>
            <Button type="submit" loading={busy === "create"} disabled={!title.trim()}>
              <Plus /> Add to-do
            </Button>
          </form>

          {clashes.length > 0 && (
            <div className="mt-3 rounded-[4px] border border-amber-500/30 bg-amber-500/8 p-2.5 text-[11.5px] text-amber-900 dark:text-amber-200">
              <p className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="size-3.5" /> Schedule clash — advisory only
              </p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {clashes.map((clash) => (
                  <li key={clash}>{clash}</li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>Open to-dos</CardTitle>
            <CardDescription>{open.length} waiting · private to your account</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {open.length === 0 ? (
              <EmptyState
                icon={<CalendarClock className="size-5" />}
                title="Nothing personal queued"
                description="Private to-dos are for reminders that never belong in a shared project."
              />
            ) : (
              open.map((todo) => {
                const overdue = Boolean(todo.dueDate && isOverdue(todo.dueDate));
                return (
                  <div key={todo.id} className="flex items-start gap-2.5 rounded-[4px] border border-border px-3 py-2">
                    <Checkbox
                      checked={todo.done}
                      onCheckedChange={(checked) => toggle(todo, checked === true)}
                      aria-label={`Mark ${todo.title} done`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium">{todo.title}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {formatDate(todo.startDate, "MMM d, HH:mm")}
                        {todo.dueDate ? ` → ${formatDate(todo.dueDate, "MMM d, HH:mm")}` : ""}
                        {" · "}
                        {timeAgo(todo.startDate)}
                      </p>
                      {todo.links.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1.5">
                          {todo.links.map((link) => (
                            <a
                              key={link}
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-full items-center gap-1 rounded-[3px] border border-border px-1.5 py-0.5 text-[10.5px] text-primary hover:underline"
                            >
                              <ExternalLink className="size-3 shrink-0" />
                              <span className="truncate">{link.replace(/^https?:\/\//, "")}</span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {overdue && <Badge variant="warning">overdue</Badge>}
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${todo.title}`}
                        loading={busy === `delete:${todo.id}`}
                        onClick={() => remove(todo)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {done.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Recently completed</CardTitle>
              <CardDescription>Last {done.length} finished to-dos.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-1.5">
              {done.map((todo) => (
                <div key={todo.id} className="flex items-center gap-2.5 rounded-[4px] border border-border/60 px-3 py-1.5">
                  <Check className="size-3.5 text-emerald-600" />
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted-foreground line-through">{todo.title}</span>
                  <Button size="sm" variant="ghost" onClick={() => toggle(todo, false)} loading={busy === `toggle:${todo.id}`}>
                    Reopen
                  </Button>
                  <Button size="icon-sm" variant="ghost" aria-label={`Delete ${todo.title}`} onClick={() => remove(todo)}>
                    <Trash2 />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
