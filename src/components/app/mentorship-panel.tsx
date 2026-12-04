"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { HandHeart, Plus, UserRound } from "lucide-react";
import { toast } from "sonner";
import type { MentorshipRow } from "@/server/services/mentorship";
import { timeAgo } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  addMentorshipCheckInAction,
  createMentorshipAction,
  setMentorshipStatusAction,
} from "@/server/actions/mentorship";

export function MentorshipPanel({
  rows,
  canManage,
  members,
  currentUserId,
}: {
  rows: MentorshipRow[];
  canManage: boolean;
  members: { userId: string; name: string }[];
  currentUserId: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [mentorId, setMentorId] = React.useState("");
  const [menteeId, setMenteeId] = React.useState("");
  const [focus, setFocus] = React.useState("");
  const [goals, setGoals] = React.useState("");
  const [checkInFor, setCheckInFor] = React.useState<MentorshipRow | null>(null);
  const [note, setNote] = React.useState("");
  const [rating, setRating] = React.useState("none");

  async function create() {
    setBusy("create");
    const result = await createMentorshipAction({
      mentorId,
      menteeId,
      focus,
      goals: goals.split("\n").map((line) => line.trim()).filter(Boolean),
    });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Mentorship created.");
    setCreateOpen(false);
    setMentorId("");
    setMenteeId("");
    setFocus("");
    setGoals("");
    router.refresh();
  }

  async function checkIn() {
    if (!checkInFor) return;
    setBusy(checkInFor.mentorship.id);
    const result = await addMentorshipCheckInAction(checkInFor.mentorship.id, {
      note,
      rating: rating === "none" ? null : Number(rating),
    });
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success(result.message ?? "Check-in saved.");
    setCheckInFor(null);
    setNote("");
    setRating("none");
    router.refresh();
  }

  async function setStatus(row: MentorshipRow, status: "active" | "paused" | "completed") {
    setBusy(row.mentorship.id);
    const result = await setMentorshipStatusAction(row.mentorship.id, status);
    setBusy(null);
    if (!result.ok) return toast.error(result.error);
    toast.success("Mentorship updated.");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-[13px]">
              <HandHeart className="size-4" /> Mentorship
            </CardTitle>
            <CardDescription>
              Pair experienced members with newer ones, set goals and keep short check-in notes. Mentorship is private to
              the pair and organization managers.
            </CardDescription>
          </div>
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
              <Plus /> Pair members
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 ? (
          <p className="text-[12px] text-muted-foreground">
            No mentorships yet. {canManage ? "Pair two members to start one." : "An owner or admin can pair members."}
          </p>
        ) : (
          rows.map((row) => {
            const mentorship = row.mentorship;
            const participant = mentorship.mentorId === currentUserId || mentorship.menteeId === currentUserId;
            return (
              <div key={mentorship.id} className="rounded-[4px] border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[13px] font-medium">
                    <UserRound className="size-3.5 text-primary" /> {row.mentorName}
                    <span className="text-muted-foreground">mentors</span> {row.menteeName}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={mentorship.status === "active" ? "success" : mentorship.status === "paused" ? "warning" : "muted"}>
                      {mentorship.status}
                    </Badge>
                    {(participant || canManage) && mentorship.status !== "completed" && (
                      <>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy === mentorship.id}
                          onClick={() => setStatus(row, mentorship.status === "paused" ? "active" : "paused")}
                        >
                          {mentorship.status === "paused" ? "Resume" : "Pause"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy === mentorship.id}
                          onClick={() => {
                            if (window.confirm("Mark this mentorship as completed?")) void setStatus(row, "completed");
                          }}
                        >
                          Complete
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <p className="mt-1 text-[12px]">{mentorship.focus}</p>
                {mentorship.goals.length > 0 && (
                  <ul className="mt-1 list-inside list-disc text-[11px] text-muted-foreground">
                    {mentorship.goals.map((goal) => (
                      <li key={goal}>{goal}</li>
                    ))}
                  </ul>
                )}
                <div className="mt-2 space-y-1.5">
                  {row.checkIns.length === 0 ? (
                    <p className="text-[11px] text-muted-foreground">No check-ins yet.</p>
                  ) : (
                    row.checkIns.map((checkIn) => (
                      <p key={checkIn.id} className="rounded-[3px] bg-muted/40 px-2 py-1 text-[11px]">
                        <span className="font-medium">{row.checkInAuthorNames[checkIn.authorId] ?? "Member"}</span>
                        {checkIn.rating ? ` · ${checkIn.rating}/5` : ""} · {timeAgo(checkIn.createdAt)} — {checkIn.note}
                      </p>
                    ))
                  )}
                </div>
                {(participant || canManage) && mentorship.status !== "completed" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2"
                    onClick={() => {
                      setCheckInFor(row);
                      setNote("");
                      setRating("none");
                    }}
                  >
                    Add check-in
                  </Button>
                )}
              </div>
            );
          })
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Pair members</DialogTitle>
            <DialogDescription>Both people receive a notification. They can pause or complete it later.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Mentor">
              <Select value={mentorId} onValueChange={setMentorId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a mentor" />
                </SelectTrigger>
                <SelectContent>
                  {members.map((member) => (
                    <SelectItem key={member.userId} value={member.userId}>
                      {member.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Mentee">
              <Select value={menteeId} onValueChange={setMenteeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Choose a mentee" />
                </SelectTrigger>
                <SelectContent>
                  {members
                    .filter((member) => member.userId !== mentorId)
                    .map((member) => (
                      <SelectItem key={member.userId} value={member.userId}>
                        {member.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Focus">
              <Input value={focus} maxLength={200} onChange={(event) => setFocus(event.target.value)} placeholder="Ship the mobile app release" />
            </Field>
            <Field label="Goals (one per line)">
              <textarea
                value={goals}
                onChange={(event) => setGoals(event.target.value)}
                rows={3}
                className="w-full rounded-[4px] border border-border bg-background px-2.5 py-2 text-[12px]"
                placeholder={"Lead a project kickoff\nReview two pull requests weekly"}
              />
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} loading={busy === "create"} disabled={!mentorId || !menteeId || focus.trim().length < 3}>
              Create mentorship
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(checkInFor)} onOpenChange={(open) => !open && setCheckInFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Check-in</DialogTitle>
            <DialogDescription>
              {checkInFor ? `${checkInFor.mentorName} → ${checkInFor.menteeName}` : ""} · notes are visible to the pair and managers.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Field label="Note">
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={4}
                maxLength={2000}
                className="w-full rounded-[4px] border border-border bg-background px-2.5 py-2 text-[12px]"
                placeholder="What was discussed, what changed, next step…"
              />
            </Field>
            <Field label="Progress rating (optional)">
              <Select value={rating} onValueChange={setRating}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No rating</SelectItem>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <SelectItem key={value} value={String(value)}>
                      {value}/5
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCheckInFor(null)}>
              Cancel
            </Button>
            <Button onClick={checkIn} loading={busy === checkInFor?.mentorship.id} disabled={note.trim().length < 3}>
              Save check-in
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
