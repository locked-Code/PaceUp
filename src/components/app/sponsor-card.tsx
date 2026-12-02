import Link from "next/link";
import { ArrowUpRight, Sparkles } from "lucide-react";
import type { PlatformSettings } from "@/lib/types";
import { Card, CardContent } from "@/components/ui/card";

export function SponsorCard({ settings, className }: { settings: PlatformSettings; className?: string }) {
  if (!settings.sponsorEnabled || !settings.sponsorTitle?.trim()) return null;
  const href = settings.sponsorHref?.trim() || "/pricing";
  const external = /^https?:\/\//i.test(href);

  const inner = (
    <Card className={`border-dashed ${className ?? ""}`}>
      <CardContent className="flex items-start gap-3 p-4">
        {settings.sponsorImageUrl ? (
          <img
            src={settings.sponsorImageUrl}
            alt=""
            width={40}
            height={40}
            className="size-10 shrink-0 rounded-md border border-border object-cover"
          />
        ) : (
          <span className="grid size-10 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Sparkles className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {settings.sponsorLabel || "Sponsored"}
          </p>
          <p className="mt-0.5 text-[13px] font-semibold">{settings.sponsorTitle}</p>
          {settings.sponsorBody ? (
            <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{settings.sponsorBody}</p>
          ) : null}
        </div>
        <ArrowUpRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
      </CardContent>
    </Card>
  );

  if (external) {
    return (
      <a href={href} target="_blank" rel="noreferrer noopener sponsored" className="block">
        {inner}
      </a>
    );
  }
  return (
    <Link href={href} className="block">
      {inner}
    </Link>
  );
}