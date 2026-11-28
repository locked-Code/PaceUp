import { notFound } from "next/navigation";
import Link from "next/link";
import { getStore } from "@/lib/db";
import type { OutboxMessage } from "@/lib/types";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DevMailPage() {
  if (process.env.NODE_ENV === "production") notFound();
  const messages = await getStore()
    .collection<OutboxMessage>("outbox")
    .find({ orderBy: { field: "createdAt", direction: "desc" }, limit: 40 });

  return (
    <div className="mx-auto max-w-3xl px-5 py-10">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-[11px] uppercase tracking-wide text-amber-600">Development only</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">Local mailbox</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Messages captured when Resend/SMS credentials are not configured. Never shown in production.
          </p>
        </div>
        <Link href="/login" className="text-[12px] font-medium text-primary underline underline-offset-4">
          Back to sign in
        </Link>
      </div>

      <div className="mt-6 space-y-3">
        {messages.length === 0 && (
          <div className="rounded-lg border border-dashed border-border p-8 text-center text-[13px] text-muted-foreground">
            No messages yet. Request a password reset or verification email to see one here.
          </div>
        )}
        {messages.map((message) => (
          <details key={message.id} className="rounded-lg border border-border bg-card p-4">
            <summary className="cursor-pointer list-none">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-medium">{message.subject ?? message.kind}</span>
                <span className="rounded-[3px] bg-muted px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                  {message.channel} · {message.kind}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                To {message.to} · {formatDateTime(message.createdAt)}
              </p>
            </summary>
            <div
              className="mt-3 border-t border-border pt-3 text-[12px] leading-relaxed [&_a]:text-primary [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: message.body }}
            />
          </details>
        ))}
      </div>
    </div>
  );
}
