import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, Lock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { getPublicPortfolio } from "@/server/services/portfolio";
import { formatDate } from "@/lib/utils";
import { UserAvatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PortfolioRequestForm } from "@/components/portfolio/portfolio-request-form";

export const metadata: Metadata = { title: "Portfolio", robots: { index: false, follow: false } };

export default async function PublicPortfolioPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const viewer = await getCurrentUser();
  const portfolio = await getPublicPortfolio(token, viewer);

  if (portfolio.status === "not_found" || portfolio.status === "expired") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center px-6 text-center">
        <div className="flex size-12 items-center justify-center rounded-lg border border-border bg-card">
          <Lock className="size-5 text-muted-foreground" />
        </div>
        <h1 className="mt-4 text-lg font-semibold">This portfolio link is unavailable</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          {portfolio.status === "expired"
            ? "The owner’s share link has expired."
            : "The link may have been revoked or typed incorrectly."}
        </p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/">Go to PaceUp</Link>
        </Button>
      </main>
    );
  }

  if (portfolio.status === "auth_required") {
    return (
      <main className="mx-auto max-w-lg px-6 py-14">
        <Card>
          <CardHeader>
            <CardTitle className="text-[15px]">{portfolio.ownerName}’s portfolio</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-[13px] text-muted-foreground">
              This portfolio requires a PaceUp sign-in. If you don’t have access yet, request it below and the owner will
              respond.
            </p>
            {lockNote()}
            <div className="flex gap-2">
              <Button asChild size="sm">
                <Link href={`/login?next=${encodeURIComponent(`/p/${token}`)}`}>Sign in</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link href={`/register?next=${encodeURIComponent(`/p/${token}`)}`}>Create account</Link>
              </Button>
            </div>
            <div className="border-t border-border pt-4">
              <PortfolioRequestForm token={token} locked={false} />
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  const { owner, team, organization, projects = [], recommendations = [], departures = [] } = portfolio;
  const scopeLabel = portfolio.scope === "team" ? "Team portfolio" : portfolio.scope === "organization" ? "Organization portfolio" : "Portfolio";

  return (
    <main className="mx-auto max-w-4xl space-y-8 px-6 py-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start">
        {owner && portfolio.scope !== "team" && portfolio.scope !== "organization" && (
          <UserAvatar name={owner.name} src={owner.avatarUrl} size={80} />
        )}
        <div className="min-w-0 flex-1 space-y-2">
          <p className="label-caps">
            {scopeLabel}
            {portfolio.shareLabel ? ` · ${portfolio.shareLabel}` : ""}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight">
            {team?.name ?? organization?.name ?? owner?.name}
          </h1>
          {team ? (
            <>
              <p className="text-[13px] text-muted-foreground">
                {team.description || "A team on PaceUp"} · Working on {team.projectTitle} · Lead: {team.leadName}
              </p>
              <div className="flex flex-wrap gap-1">
                {team.members.map((member, index) => (
                  <Badge key={`${member.name}-${index}`} variant="outline">
                    {member.name}
                    {member.role === "Team lead" ? " · lead" : ""}
                  </Badge>
                ))}
              </div>
            </>
          ) : organization ? (
            <p className="text-[13px] text-muted-foreground">
              {organization.name} · {organization.memberCount} active member{organization.memberCount === 1 ? "" : "s"}
            </p>
          ) : (
            <>
              <p className="text-[13px] text-muted-foreground">
                {owner?.profession || "Member"}
                {owner?.country ? ` · ${owner.country}` : ""}
              </p>
              {owner?.bio && <p className="max-w-2xl whitespace-pre-line text-[13px]">{owner.bio}</p>}
              {owner && owner.skills.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {owner.skills.map((skill) => (
                    <Badge key={skill} variant="outline">
                      {skill}
                    </Badge>
                  ))}
                </div>
              )}
              {portfolio.contact && (
                <div className="flex flex-wrap gap-3 pt-1 text-[12px]">
                  <a href={`mailto:${portfolio.contact.email}`} className="text-primary hover:underline">
                    {portfolio.contact.email}
                  </a>
                  {portfolio.contact.website && /^https?:\/\//i.test(portfolio.contact.website) && (
                    <a
                      href={portfolio.contact.website}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="inline-flex items-center gap-1 text-primary hover:underline"
                    >
                      Website <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </header>

      {organization && organization.members.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Members</h2>
          <div className="flex flex-wrap gap-1.5">
            {organization.members.map((member, index) => (
              <Badge key={`${member.name}-${index}`} variant="outline">
                {member.name} · {member.role}
              </Badge>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-[15px] font-semibold">{team ? "Project" : "Selected projects"}</h2>
        {projects.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">No projects are shared on this portfolio.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {projects.map((project) => (
              <article key={project.id} className="rounded-lg border border-border bg-card p-4">
                <div className="flex items-center gap-2">
                  <span className="size-2.5 rounded-[2px]" style={{ backgroundColor: project.accentColor }} aria-hidden />
                  <h3 className="min-w-0 flex-1 truncate text-[13px] font-semibold">{project.title}</h3>
                  <Badge variant="muted">{project.status.replace("_", " ")}</Badge>
                </div>
                <p className="mt-2 text-[12px] text-muted-foreground">{project.description}</p>
                <p className="mt-2 text-[10px] text-muted-foreground">
                  {formatDate(project.startDate, "MMM yyyy")} – {formatDate(project.endDate, "MMM yyyy")}
                </p>
                {project.tags.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {project.tags.slice(0, 6).map((tag) => (
                      <Badge key={tag} variant="outline">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {recommendations.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Recommendations</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {recommendations.map((rec, index) => (
              <blockquote key={index} className="rounded-lg border border-border bg-muted/20 p-4 text-[12px]">
                “{rec.message}”
                <footer className="mt-2 text-[10px] text-muted-foreground">— {rec.fromName}</footer>
              </blockquote>
            ))}
          </div>
        </section>
      )}

      {departures.length > 0 && (
        <section>
          <h2 className="mb-3 text-[15px] font-semibold">Access history</h2>
          <ul className="space-y-2">
            {departures.map((event, index) => (
              <li key={index} className="rounded-lg border border-border bg-card px-4 py-3">
                <p className="text-[12px] font-medium">
                  {event.action === "suspend" ? "Suspended" : "Removed"} from {event.scopeName}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {formatDate(event.createdAt, "MMM d, yyyy")} · {event.reasons.join(", ")}
                </p>
                <p className="mt-1 text-[11px]">{event.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="border-t border-border pt-6 text-center text-[11px] text-muted-foreground">
        Shared privately via PaceUp ·{" "}
        <Link href="/" className="text-primary hover:underline">
          paceup
        </Link>
      </footer>
    </main>
  );
}

function lockNote() {
  return (
    <p className="text-[11px] text-muted-foreground">
      No payment or subscription is required to view a portfolio. Access requests are decided by the owner.
    </p>
  );
}
