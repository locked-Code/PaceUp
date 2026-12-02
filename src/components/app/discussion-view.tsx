"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, CornerUpLeft, MessageSquare, Scale, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { DiscussionView as DiscussionPostView } from "@/server/services/discussions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  createDiscussionAction,
  deleteDiscussionAction,
  resolveDiscussionAction,
} from "@/server/actions/discussions";
import { timeAgo } from "@/lib/utils";

const REASONS = {
  scope: "Scope",
  budget: "Budget",
  timeline: "Timeline",
  quality: "Quality",
  risk: "Risk",
  other: "Other",
} as const;

const KIND_META = {
  comment: { label: "Comment", icon: MessageSquare },
  decision: { label: "Decision", icon: CheckCircle2 },
  objection: { label: "Objection", icon: Scale },
} as const;

type Kind = keyof typeof KIND_META;

export function DiscussionView({
  projectId,
  posts,
  currentUserId,
  canPost,
  leadership,
}: {
  projectId: string;
  posts: DiscussionPostView[];
  currentUserId: string;
  canPost: boolean;
  leadership: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = React.useState<Kind>("comment");
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [reason, setReason] = React.useState<keyof typeof REASONS>("scope");
  const [replyTo, setReplyTo] = React.useState<DiscussionPostView | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [filter, setFilter] = React.useState<"open" | "all" | "decisions" | "objections">("open");
  const [closing, setClosing] = React.useState<DiscussionPostView | null>(null);
  const [resolution, setResolution] = React.useState("");
  const [closeStatus, setCloseStatus] = React.useState<"resolved" | "dismissed">("resolved");

  const visible = posts.filter((post) => {
    if (filter === "open") return post.status === "open";
    if (filter === "decisions") return post.kind === "decision";
    if (filter === "objections") return post.kind === "objection";
    return true;
  });

  async function submit() {
    if (!body.trim()) return;
    setBusy(true);
    const result = await createDiscussionAction(projectId, {
      kind,
      title: title.trim() || undefined,
      body: body.trim(),
      parentId: replyTo?.id,
      reasonType: kind === "objection" ? reason : undefined,
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Posted.");
    setBody("");
    setTitle("");
    setReplyTo(null);
    router.refresh();
  }

  async function close() {
    if (!closing) return;
    setBusy(true);
    const result = await resolveDiscussionAction(projectId, closing.id, {
      status: closeStatus,
      resolution: resolution.trim(),
    });
    setBusy(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Closed.");
    setClosing(null);
    setResolution("");
    router.refresh();
  }

  async function remove(id: string) {
    const result = await deleteDiscussionAction(projectId, id);
    if (!result.ok) toast.error(result.error);
    else {
      toast.success("Removed.");
      router.refresh();
    }
  }

  function renderPost(post: DiscussionPostView, depth = 0) {
    const meta = KIND_META[post.kind];
    const Icon = meta.icon;
    const canClose = post.status === "open" && (leadership || post.authorId === currentUserId || post.kind === "decision");
    return (
      <li key={post.id} className={depth ? "ml-5 border-l border-border pl-4" : ""}>
        <div className="py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="grid size-7 place-items-center overflow-hidden rounded-full bg-muted text-[10px] font-semibold">
              {post.authorAvatar ? (
                <img src={post.authorAvatar} alt="" width={28} height={28} className="size-full object-cover" />
              ) : (
                post.authorName.slice(0, 1).toUpperCase()
              )}
            </span>
            <span className="text-[13px] font-medium">{post.authorName}</span>
            <Badge variant={post.kind === "objection" ? "warning" : post.kind === "decision" ? "default" : "outline"}>
              <Icon className="mr-1 size-3" />
              {meta.label}
            </Badge>
            {post.reasonType && (
              <span className="rounded-[3px] border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                {REASONS[post.reasonType]}
              </span>
            )}
            <span className="text-[11px] text-muted-foreground">{timeAgo(post.createdAt)}</span>
            {post.status !== "open" && (
              <Badge variant={post.status === "resolved" ? "success" : "outline"}>{post.status}</Badge>
            )}
          </div>
          {post.title && <p className="mt-2 text-[14px] font-semibold">{post.title}</p>}
          <p className="mt-1 whitespace-pre-wrap text-[13px] leading-6 text-foreground/90">{post.body}</p>
          {post.resolution && (
            <div className="mt-2 rounded-md border border-emerald-500/25 bg-emerald-500/[0.06] px-3 py-2 text-[12px]">
              <span className="font-medium">
                {post.status === "resolved" ? "Resolved" : "Dismissed"} by {post.resolvedByName ?? "a member"}:
              </span>{" "}
              {post.resolution}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {canPost && depth === 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setReplyTo(post);
                  setKind("comment");
                  setBody("");
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <CornerUpLeft /> Reply
              </Button>
            )}
            {canClose && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setClosing(post);
                  setResolution("");
                  setCloseStatus("resolved");
                }}
              >
                <CheckCircle2 /> Close
              </Button>
            )}
            {post.authorId === currentUserId && (
              <Button variant="ghost" size="sm" onClick={() => remove(post.id)}>
                <Trash2 /> Delete
              </Button>
            )}
          </div>
          {post.replies.length > 0 && (
            <ul className="mt-1">{post.replies.map((reply) => renderPost(reply, depth + 1))}</ul>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="space-y-4">
      {canPost && (
        <Card>
          <CardHeader>
            <CardTitle>Start a discussion</CardTitle>
            <CardDescription>
              Decisions collect opinions before work starts. Objections must state a reason, so “no” always comes with
              why — nothing here disciplines anyone automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {replyTo && (
              <div className="flex items-start justify-between gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-[12px]">
                <span className="min-w-0">
                  Replying to <strong>{replyTo.authorName}</strong>: {replyTo.body.slice(0, 120)}
                </span>
                <button type="button" className="text-muted-foreground hover:text-foreground" onClick={() => setReplyTo(null)}>
                  Cancel
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(KIND_META) as Kind[]).map((option) => {
                const meta = KIND_META[option];
                const Icon = meta.icon;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-1.5 text-[12px] font-medium transition-colors ${
                      kind === option ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                    aria-pressed={kind === option}
                  >
                    <Icon className="size-3.5" /> {meta.label}
                  </button>
                );
              })}
            </div>
            {kind === "decision" && (
              <div className="space-y-1.5">
                <Label>The decision</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Freeze scope for v1 on Dec 12" maxLength={160} />
              </div>
            )}
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={kind === "objection" ? "What is the concern, and what evidence supports it?" : "Share context, opinion or the decision rationale…"}
              maxLength={5000}
              rows={4}
            />
            {kind === "objection" && (
              <div className="max-w-xs space-y-1.5">
                <Label>Reason</Label>
                <Select value={reason} onValueChange={(v) => setReason(v as keyof typeof REASONS)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(REASONS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="flex justify-end">
              <Button onClick={submit} loading={busy} disabled={!body.trim()}>
                {kind === "objection" ? "Record objection" : kind === "decision" ? "Propose decision" : "Post comment"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ["open", "Open"],
            ["all", "All"],
            ["decisions", "Decisions"],
            ["objections", "Objections"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`rounded-[4px] border px-2.5 py-1 text-[12px] font-medium ${
              filter === key ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <Card>
        <CardContent className="p-4">
          {visible.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Nothing here yet. Start a thread, propose a decision, or raise a reasoned objection.
            </p>
          ) : (
            <ul className="divide-y divide-border/70">{visible.map((post) => renderPost(post))}</ul>
          )}
        </CardContent>
      </Card>

      <Dialog open={Boolean(closing)} onOpenChange={(open) => !open && setClosing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Close this {closing?.kind}</DialogTitle>
            <DialogDescription>Record the outcome so it becomes searchable history.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="flex gap-1.5">
              {(["resolved", "dismissed"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setCloseStatus(status)}
                  className={`rounded-[4px] border px-3 py-1.5 text-[12px] font-medium capitalize ${
                    closeStatus === status ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <Textarea
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="What was decided and why?"
              rows={4}
              maxLength={2000}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setClosing(null)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={close} loading={busy} disabled={resolution.trim().length < 3}>
              Save outcome
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}