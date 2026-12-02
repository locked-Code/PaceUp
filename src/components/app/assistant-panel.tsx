"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardCopy,
  CreditCard,
  ExternalLink,
  HardDrive,
  Loader2,
  Mail,
  MessageSquare,
  ScrollText,
  Sparkles,
  TriangleAlert,
  UserRound,
} from "lucide-react";
import { toast } from "sonner";
import { AI_FEATURES } from "@/lib/ai";
import type { AppLog, Notification, NotificationType } from "@/lib/types";
import type { AiResult } from "@/server/services/ai";
import { cn, timeAgo } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { runAiAction } from "@/server/actions/ai";
import { UPGRADE_CTA, ctaForCode, notifyError } from "@/lib/notify-client";
import { markAllNotificationsReadAction, markNotificationReadAction, listNotificationsAction } from "@/server/actions/notifications";
import { listMyLogsAction } from "@/server/actions/app-log";
import { listMyProjectsAction } from "@/server/actions/projects";

const QUICK_FEATURES = ["project_plan", "task_breakdown", "message_polish", "meeting_notes"];

const NOTIFICATION_ICONS: Partial<Record<NotificationType, React.ComponentType<{ className?: string }>>> = {
  task_assigned: CheckCircle2,
  task_submitted: CheckCircle2,
  task_reviewed: CheckCircle2,
  deadline: Bell,
  invitation: Mail,
  invitation_response: Mail,
  message: MessageSquare,
  mention: MessageSquare,
  billing: CreditCard,
  storage: HardDrive,
  member_changed: UserRound,
  team: UserRound,
};

const STATUS_DOT: Record<string, string> = {
  success: "bg-emerald-500",
  failed: "bg-destructive",
  started: "bg-blue-500",
  queued: "bg-amber-500",
  info: "bg-muted-foreground/50",
};

function NotificationRow({ item, onRead }: { item: Notification; onRead: (id: string) => void }) {
  const Icon = NOTIFICATION_ICONS[item.type] ?? Bell;
  const unread = !item.readAt;
  const content = (
    <span className="flex w-full gap-2.5">
      <span
        className={cn(
          "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border border-border",
          unread ? "bg-primary/10 text-primary" : "bg-muted/40 text-muted-foreground"
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[12px]", unread ? "font-semibold text-foreground" : "font-medium text-foreground/80")}>
          {item.title}
        </span>
        {item.body && <span className="block line-clamp-2 text-[11px] leading-4 text-muted-foreground">{item.body}</span>}
        <span className="block text-[10px] text-muted-foreground/80">{timeAgo(item.createdAt)}</span>
      </span>
      {unread && <span className="mt-2 size-1.5 shrink-0 rounded-full bg-primary" />}
    </span>
  );

  const className = "block rounded-[4px] px-2 py-2 text-left transition-colors hover:bg-muted/60";

  if (item.href) {
    return (
      <Link href={item.href} className={className} onClick={() => unread && onRead(item.id)}>
        {content}
      </Link>
    );
  }
  return (
    <button type="button" className={cn(className, "w-full")} onClick={() => unread && onRead(item.id)}>
      {content}
    </button>
  );
}

export function AssistantPanel({
  initialUnread,
  aiConfigured,
  aiEnabled,
  aiUsed,
  aiLimit,
}: {
  initialUnread: number;
  aiConfigured: boolean;
  aiEnabled: boolean;
  aiUsed: number;
  aiLimit: number;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [notifications, setNotifications] = React.useState<Notification[]>([]);
  const [unread, setUnread] = React.useState(initialUnread);
  const [logs, setLogs] = React.useState<AppLog[]>([]);
  const [projects, setProjects] = React.useState<{ id: string; title: string }[]>([]);
  const [loadingInbox, setLoadingInbox] = React.useState(false);

  const [featureId, setFeatureId] = React.useState("message_polish");
  const [projectId, setProjectId] = React.useState("");
  const [prompt, setPrompt] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<AiResult | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const feature = AI_FEATURES.find((f) => f.id === featureId) ?? AI_FEATURES[0];
  const needsProject = feature.context !== "freeform";
  const exhausted = aiUsed >= aiLimit;
  const blocked = !aiConfigured || !aiEnabled || exhausted;
  const quotaPct = aiLimit > 0 ? Math.min(100, Math.round((aiUsed / aiLimit) * 100)) : 0;

  React.useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingInbox(true);
    void listNotificationsAction(15)
      .then((response) => {
        if (cancelled || !response.ok || !response.data) return;
        setNotifications(response.data.notifications);
        setUnread(response.data.unread);
      })
      .finally(() => {
        if (!cancelled) setLoadingInbox(false);
      });
    void listMyLogsAction(25).then((response) => {
      if (!cancelled && response.ok && response.data) setLogs(response.data.logs);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  React.useEffect(() => {
    if (!open || projects.length > 0) return;
    void listMyProjectsAction().then((response) => {
      if (!response.ok || !response.data) return;
      setProjects(response.data.projects);
      setProjectId((current) => current || response.data!.projects[0]?.id || "");
    });
  }, [open, projects.length]);

  async function markRead(id: string) {
    setNotifications((rows) => rows.map((row) => (row.id === id ? { ...row, readAt: new Date().toISOString() } : row)));
    setUnread((value) => Math.max(0, value - 1));
    const response = await markNotificationReadAction(id);
    if (!response.ok) toast.error(response.error);
    router.refresh();
  }

  async function markAllRead() {
    const response = await markAllNotificationsReadAction();
    if (!response.ok) {
      toast.error(response.error);
      return;
    }
    const now = new Date().toISOString();
    setNotifications((rows) => rows.map((row) => ({ ...row, readAt: row.readAt ?? now })));
    setUnread(0);
    toast.success(response.data?.count ? `Marked ${response.data.count} notifications as read.` : "Inbox is already clear.");
    router.refresh();
  }

  async function generate() {
    setBusy(true);
    setError(null);
    const response = await runAiAction(feature.id, {
      projectId: needsProject ? projectId : undefined,
      prompt: prompt.trim() || undefined,
    });
    setBusy(false);
    if (!response.ok) {
      setError(response.error);
      if (ctaForCode(response.code)) {
        notifyError("Draft not generated", { description: response.error, cta: UPGRADE_CTA });
      } else {
        toast.error(response.error);
      }
      return;
    }
    setResult(response.data ?? null);
    toast.success("Draft ready — review it before use.", { id: "assistant-generated" });
    router.refresh();
  }

  async function copyResult() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      toast.success("Copied to clipboard.");
    } catch {
      toast.error("Clipboard is unavailable in this browser.");
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="relative"
        aria-label="Open assistant"
        title="Assistant — notifications and AI drafting"
        onClick={() => setOpen(true)}
      >
        <Sparkles />
        {unread > 0 && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-primary" />}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full max-w-full gap-0 p-0 sm:max-w-[420px]">
          <SheetTitle className="sr-only">Assistant</SheetTitle>

          <div className="border-b border-border px-4 py-3 pr-12">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full bg-primary/10 text-primary">
                <Sparkles className="size-4" />
              </span>
              <div>
                <p className="text-[13px] font-semibold leading-tight">Assistant</p>
                <p className="text-[11px] text-muted-foreground">Your inbox and AI drafting, side by side.</p>
              </div>
            </div>
          </div>

          <div className="border-b border-border bg-muted/25 p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                <Bell className="size-3.5 text-primary" /> Notifications
                {unread > 0 && <Badge variant="default" className="px-1.5 py-0 text-[10px]">{unread > 99 ? "99+" : unread}</Badge>}
              </span>
              <div className="flex items-center gap-1">
                {loadingInbox && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
                <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={markAllRead} disabled={unread === 0}>
                  <CheckCheck className="size-3.5" /> Mark all read
                </Button>
              </div>
            </div>
            <div className="max-h-[228px] space-y-0.5 overflow-y-auto rounded-[4px] border border-border bg-card p-1">
              {notifications.length === 0 && !loadingInbox && (
                <p className="px-2 py-6 text-center text-[11px] text-muted-foreground">
                  You&apos;re all caught up — no notifications yet.
                </p>
              )}
              {notifications.map((item) => (
                <NotificationRow key={item.id} item={item} onRead={markRead} />
              ))}
            </div>
            <div className="mt-1.5 flex justify-end">
              <Link
                href="/app/notifications"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
              >
                Open inbox <ExternalLink className="size-3" />
              </Link>
            </div>
          </div>

          <Tabs defaultValue="assist" className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2">
            <TabsList className="w-full justify-start">
              <TabsTrigger value="assist" className="flex-1 gap-1.5 text-[12px]">
                <Sparkles className="size-3.5" /> AI assist
              </TabsTrigger>
              <TabsTrigger value="activity" className="flex-1 gap-1.5 text-[12px]">
                <ScrollText className="size-3.5" /> Activity
              </TabsTrigger>
            </TabsList>

            <TabsContent value="assist" className="mt-3 flex min-h-0 flex-1 flex-col space-y-3 overflow-y-auto pr-0.5">
              {!aiConfigured && (
                <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] leading-4">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  <span>
                    AI is not configured on this deployment. Add <code className="font-mono">GEMINI_API_KEY</code> on the
                    server to enable drafts.
                  </span>
                </div>
              )}
              {aiConfigured && !aiEnabled && (
                <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/30 bg-amber-500/10 p-2 text-[11px] leading-4">
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  <span>AI is temporarily disabled platform-wide by an administrator.</span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {QUICK_FEATURES.map((id) => {
                  const item = AI_FEATURES.find((f) => f.id === id);
                  if (!item) return null;
                  const active = featureId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        setFeatureId(id);
                        setResult(null);
                        setError(null);
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                        active
                          ? "border-primary/40 bg-primary/10 text-primary"
                          : "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                      )}
                      aria-pressed={active}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="assistant-feature" className="text-[11px] text-muted-foreground">
                  Assistant
                </Label>
                <Select
                  value={featureId}
                  onValueChange={(value) => {
                    setFeatureId(value);
                    setResult(null);
                    setError(null);
                  }}
                >
                  <SelectTrigger id="assistant-feature" className="h-8 text-[12px]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {AI_FEATURES.map((item) => (
                      <SelectItem key={item.id} value={item.id} className="text-[12px]">
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10.5px] leading-4 text-muted-foreground">{feature.description}</p>
              </div>

              {needsProject && (
                <div className="space-y-1.5">
                  <Label className="text-[11px] text-muted-foreground">Project context</Label>
                  <Select value={projectId} onValueChange={setProjectId}>
                    <SelectTrigger className="h-8 text-[12px]">
                      <SelectValue placeholder={projects.length ? "Choose a project" : "No projects yet"} />
                    </SelectTrigger>
                    <SelectContent>
                      {projects.map((project) => (
                        <SelectItem key={project.id} value={project.id} className="text-[12px]">
                          {project.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="assistant-prompt" className="text-[11px] text-muted-foreground">
                  {feature.context === "freeform" ? "Your text (required)" : "Extra instructions (optional)"}
                </Label>
                <Textarea
                  id="assistant-prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={4}
                  maxLength={6000}
                  placeholder={
                    feature.context === "freeform"
                      ? "Paste notes, a draft message, or the details to work from…"
                      : "Anything specific to focus on?"
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={generate}
                  loading={busy}
                  disabled={blocked || (needsProject && !projectId) || (feature.context === "freeform" && prompt.trim().length < 10)}
                >
                  <Sparkles /> Generate draft
                </Button>
                <span className="text-[10px] text-muted-foreground">Advisory only — nothing is applied automatically.</span>
              </div>

              {error && <p className="text-[11px] text-destructive">{error}</p>}

              {result && (
                <div className="rounded-[4px] border border-border bg-card">
                  <div className="flex items-center justify-between border-b border-border px-2.5 py-1.5">
                    <span className="text-[11px] font-semibold">Draft</span>
                    <Button variant="ghost" size="sm" className="h-6 gap-1 px-1.5 text-[11px]" onClick={copyResult}>
                      <ClipboardCopy className="size-3" /> Copy
                    </Button>
                  </div>
                  <div className="max-h-60 overflow-y-auto whitespace-pre-wrap px-2.5 py-2 text-[12px] leading-5">
                    {result.text}
                  </div>
                </div>
              )}

              <div className="rounded-[4px] border border-border bg-muted/20 p-2">
                <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                  <span>Monthly AI quota</span>
                  <span className="tabular-nums">
                    {aiUsed} / {aiLimit}
                  </span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-border">
                  <div className={cn("h-full rounded-full", exhausted ? "bg-destructive" : "bg-primary")} style={{ width: `${quotaPct}%` }} />
                </div>
                <Link
                  href="/app/ai"
                  onClick={() => setOpen(false)}
                  className="mt-1.5 inline-flex items-center gap-1 text-[10.5px] font-medium text-primary hover:underline"
                >
                  Open AI studio for the full workspace <ExternalLink className="size-3" />
                </Link>
              </div>
            </TabsContent>

            <TabsContent value="activity" className="mt-3 flex min-h-0 flex-1 flex-col overflow-y-auto pr-0.5">
              {logs.length === 0 ? (
                <p className="px-2 py-8 text-center text-[11px] text-muted-foreground">
                  No recent activity recorded yet. Clicks, uploads, downloads and payments show up here.
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {logs.map((log) => (
                    <li key={log.id} className="flex items-start gap-2 rounded-[3px] px-1.5 py-1.5 hover:bg-muted/40">
                      <span className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", STATUS_DOT[log.status] ?? STATUS_DOT.info)} />
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] text-foreground/90">{log.summary}</p>
                        <p className="text-[10px] text-muted-foreground">
                          {log.category} · {log.status} · {timeAgo(log.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 border-t border-border pt-2">
                <Link
                  href="/app/logs"
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  Open full activity log <ExternalLink className="size-3" />
                </Link>
              </div>
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>
    </>
  );
}
