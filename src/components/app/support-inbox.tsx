"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mail, Send } from "lucide-react";
import { toast } from "sonner";
import type { SupportTicket } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { replySupportTicketAction, setSupportTicketStatusAction } from "@/server/actions/admin-console";
import { timeAgo } from "@/lib/utils";

export function SupportInbox({
  tickets,
  canReply,
}: {
  tickets: SupportTicket[];
  canReply: boolean;
}) {
  const router = useRouter();
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [body, setBody] = React.useState("");
  const [busy, setBusy] = React.useState<string | null>(null);

  async function reply(ticket: SupportTicket) {
    setBusy(`reply:${ticket.id}`);
    const result = await replySupportTicketAction(ticket.id, body);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Reply sent.");
    setBody("");
    setOpenId(null);
    router.refresh();
  }

  async function setStatus(ticket: SupportTicket, status: SupportTicket["status"]) {
    setBusy(`status:${ticket.id}`);
    const result = await setSupportTicketStatusAction(ticket.id, status);
    setBusy(null);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success(result.message ?? "Ticket updated.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {tickets.length === 0 && (
        <Card>
          <CardContent className="py-8 text-center text-[13px] text-muted-foreground">
            No support messages yet. Messages from the public contact form land here.
          </CardContent>
        </Card>
      )}
      {tickets.map((ticket) => {
        const open = openId === ticket.id;
        return (
          <Card key={ticket.id}>
            <CardHeader className="gap-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <CardTitle className="text-[15px]">{ticket.subject}</CardTitle>
                  <CardDescription>
                    {ticket.name} · {ticket.email} · {timeAgo(ticket.createdAt)}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={ticket.priority === "high" ? "destructive" : ticket.priority === "low" ? "muted" : "info"}>
                    {ticket.priority}
                  </Badge>
                  <Badge variant={ticket.status === "resolved" || ticket.status === "closed" ? "success" : "warning"}>
                    {ticket.status.replace("_", " ")}
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground">{ticket.message}</p>

              {ticket.replies.length > 0 && (
                <div className="space-y-2 border-l-2 border-primary/30 pl-3">
                  {ticket.replies.map((entry, index) => (
                    <div key={`${ticket.id}-${index}`}>
                      <p className="text-[11px] font-medium">
                        {entry.authorName} · {timeAgo(entry.at)}
                      </p>
                      <p className="whitespace-pre-wrap text-[12px] text-muted-foreground">{entry.body}</p>
                    </div>
                  ))}
                </div>
              )}

              {canReply && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => setOpenId(open ? null : ticket.id)}>
                    <Mail /> {open ? "Close reply" : "Reply"}
                  </Button>
                  <Select
                    value={ticket.status}
                    onValueChange={(value) => setStatus(ticket, value as SupportTicket["status"])}
                    disabled={busy === `status:${ticket.id}`}
                  >
                    <SelectTrigger className="h-8 w-[150px] text-[12px]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="open">Open</SelectItem>
                      <SelectItem value="in_progress">In progress</SelectItem>
                      <SelectItem value="resolved">Resolved</SelectItem>
                      <SelectItem value="closed">Closed</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {open && canReply && (
                <div className="space-y-2">
                  <Textarea
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    rows={4}
                    placeholder="Write a reply. It is emailed to the sender and recorded on the ticket."
                    autoFocus
                  />
                  <Button size="sm" onClick={() => reply(ticket)} disabled={!body.trim()} loading={busy === `reply:${ticket.id}`}>
                    <Send /> Send reply
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}