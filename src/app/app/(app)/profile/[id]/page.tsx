import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ExternalLink, Lock, Pencil } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { USER_ROLE_LABEL } from "@/lib/constants";
import type { Project, ProjectMember, Recommendation, User } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { RoleBadge } from "@/components/app/status-badges";
import { RecommendDialog } from "@/components/app/recommend-dialog";

export const metadata: Metadata = { title: "Profile" };

const VISIBILITY_COPY: Record<User["profileVisibility"], string> = {
  public: "Anyone signed in to PaceUp can see this profile.",
  members: "Only people who share a project with this member can see this profile.",
  private: "This profile is private. Only the member can see it.",
};

export default async function ProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await requireUser();
  const db = getStore();
  const target = await db.collection<User>("users").get(id);
  if (!target || target.status === "deleted") notFound();

  const isSelf = target.id === viewer.id;
  const isAdmin = viewer.role === "admin";

  const [myMemberships, theirMemberships, allProjects, recommendations, allUsers] = await Promise.all([
    db.collection<ProjectMember>("project_members").find({ where: { userId: viewer.id, status: "active" } }),
    db.collection<ProjectMember>("project_members").find({ where: { userId: target.id, status: "active" } }),
    db.collection<Project>("projects").find(),
    db.collection<Recommendation>("recommendations").find({ where: { toUserId: target.id }, limit: 20 }),
    db.collection<User>("users").find(),
  ]);
  const nameById = new Map(allUsers.map((u) => [u.id, u.name]));
  const myProjectIds = new Set(myMemberships.map((m) => m.projectId));
  const sharedMemberships = theirMemberships.filter((m) => myProjectIds.has(m.projectId));
  const projectById = new Map(allProjects.map((p) => [p.id, p]));
  const shared = sharedMemberships
    .map((m) => ({ project: projectById.get(m.projectId), role: m.role }))
    .filter((entry): entry is { project: Project; role: ProjectMember["role"] } => Boolean(entry.project));
  const orgRecommend =
    !isSelf &&
    Boolean(viewer.orgId) &&
    viewer.orgId === target.orgId &&
    ["owner", "admin", "supervisor"].includes(viewer.orgRole ?? "");

  const canView =
    isSelf ||
    isAdmin ||
    target.profileVisibility === "public" ||
    (target.profileVisibility === "members" && shared.length > 0);

  if (!canView) {
    return (
      <div className="mx-auto max-w-lg">
        <EmptyState
          icon={<Lock className="size-5" />}
          title="This profile is restricted"
          description={`${VISIBILITY_COPY[target.profileVisibility]} Ask ${target.name.split(" ")[0]} to change their visibility if you need to see it.`}
          action={
            <Button variant="outline" asChild>
              <Link href="/app">Back to console</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const socials = Object.entries(target.socials ?? {}).filter(
    (entry): entry is [string, string] => Boolean(entry[1]) && /^https?:\/\//i.test(entry[1]!)
  );

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start">
          <UserAvatar name={target.name} src={target.avatarUrl} size={72} />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight">{target.name}</h1>
              <Badge variant="muted">{USER_ROLE_LABEL[target.role]}</Badge>
              {target.status === "suspended" && <Badge variant="destructive">Account suspended</Badge>}
            </div>
            <p className="text-[13px] text-muted-foreground">
              {target.profession || "Member"}
              {target.country ? ` · ${target.country}` : ""} · {target.timezone}
            </p>
            {target.bio && <p className="max-w-2xl whitespace-pre-line text-[13px]">{target.bio}</p>}
            {target.skills.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {target.skills.slice(0, 12).map((skill) => (
                  <Badge key={skill} variant="outline">
                    {skill}
                  </Badge>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-1 text-[12px] text-muted-foreground">
              <span>Joined {formatDate(target.createdAt, "MMMM yyyy")}</span>
              {target.website && /^https?:\/\//i.test(target.website) && (
                <a href={target.website} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-primary hover:underline">
                  Website <ExternalLink className="size-3" />
                </a>
              )}
              {socials.map(([key, url]) => (
                <a key={key} href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-primary hover:underline">
                  {key} <ExternalLink className="size-3" />
                </a>
              ))}
            </div>
          </div>
          {isSelf && (
            <Button variant="outline" size="sm" asChild>
              <Link href="/app/settings">
                <Pencil /> Edit profile
              </Link>
            </Button>
          )}
          {!isSelf && (shared.length > 0 || orgRecommend) && (
            <RecommendDialog
              toUserId={target.id}
              toName={target.name.split(" ")[0]}
              projects={shared.map(({ project }) => ({ id: project.id, title: project.title }))}
              orgId={shared.length === 0 && orgRecommend ? viewer.orgId! : null}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Shared projects</CardTitle>
        </CardHeader>
        <CardContent>
          {shared.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">
              {isSelf
                ? "You’re not on any project teams yet."
                : "You don’t currently share a project with this member."}
            </p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {shared.map(({ project, role }) => (
                <li key={project.id}>
                  <Link
                    href={`/app/projects/${project.id}`}
                    className="flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[12px] hover:bg-muted/40"
                  >
                    <span className="size-2 rounded-[2px]" style={{ backgroundColor: project.accentColor }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{project.title}</span>
                    <RoleBadge role={role} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-[13px]">Recommendations</CardTitle>
        </CardHeader>
        <CardContent>
          {recommendations.length === 0 ? (
            <p className="text-[12px] text-muted-foreground">
              {isSelf ? "Teammates can recommend your work from this page." : "No recommendations yet."}
            </p>
          ) : (
            <ul className="space-y-2">
              {recommendations.map((rec) => (
                <li key={rec.id} className="rounded-[4px] border border-border px-3 py-2">
                  <p className="text-[12px]">“{rec.message}”</p>
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    — {nameById.get(rec.fromUserId) ?? "Teammate"} · {formatDate(rec.createdAt, "MMM yyyy")}
                  </p>
                  {rec.tags.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {rec.tags.map((tag) => (
                        <Badge key={tag} variant="muted">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <p className="text-[11px] text-muted-foreground">{VISIBILITY_COPY[target.profileVisibility]}</p>
    </div>
  );
}
