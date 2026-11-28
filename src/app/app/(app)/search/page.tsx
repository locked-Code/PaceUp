import type { Metadata } from "next";
import Link from "next/link";
import { FileText, FolderKanban, Search, Users } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import type { Project, ProjectMember, Resource, Task, User } from "@/lib/types";
import { PageHeader, EmptyState } from "@/components/ui/empty-state";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { TaskStatusBadge } from "@/components/app/status-badges";
import { Badge } from "@/components/ui/badge";

export const metadata: Metadata = { title: "Search" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  const query = (q ?? "").trim();
  const user = await requireUser();

  if (!query) {
    return (
      <div className="space-y-5">
        <PageHeader title="Search" description="Find projects, tasks, teammates and files across your workspace." />
        <SearchForm defaultValue="" />
        <EmptyState
          icon={<Search className="size-5" />}
          title="Search your workspace"
          description="Search only covers projects you belong to. Nothing from other people’s private work is exposed."
        />
      </div>
    );
  }

  const db = getStore();
  const needle = query.toLowerCase();
  const memberships = await db
    .collection<ProjectMember>("project_members")
    .find({ where: { userId: user.id, status: "active" } });
  const projectIds = new Set(memberships.map((m) => m.projectId));

  const allProjects = await db.collection<Project>("projects").find();
  const visibleProjects = allProjects.filter((p) => projectIds.has(p.id));
  const [tasks, resources, users, allMemberships] = await Promise.all([
    db.collection<Task>("tasks").find(),
    db.collection<Resource>("resources").find(),
    db.collection<User>("users").find(),
    db.collection<ProjectMember>("project_members").find({ where: { status: "active" } }),
  ]);

  const projectById = new Map(visibleProjects.map((p) => [p.id, p]));
  const projectMatches = visibleProjects
    .filter((p) =>
      [p.title, p.description, p.category, p.scope ?? "", ...p.tags].some((v) => v.toLowerCase().includes(needle))
    )
    .slice(0, 6);

  const taskMatches = tasks
    .filter(
      (t) =>
        projectIds.has(t.projectId) &&
        (t.title.toLowerCase().includes(needle) || t.description.toLowerCase().includes(needle))
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 8);

  const teammateIds = new Set(
    allMemberships.filter((m) => projectIds.has(m.projectId)).map((m) => m.userId)
  );
  const peopleMatches = users
    .filter(
      (u) =>
        teammateIds.has(u.id) &&
        (u.name.toLowerCase().includes(needle) ||
          u.email.toLowerCase().includes(needle) ||
          (u.profession ?? "").toLowerCase().includes(needle))
    )
    .slice(0, 6);

  const fileMatches = resources
    .filter(
      (r) =>
        Boolean(r.projectId) &&
        projectIds.has(r.projectId!) &&
        (r.title.toLowerCase().includes(needle) || (r.fileName ?? "").toLowerCase().includes(needle))
    )
    .slice(0, 6)
    .map((r) => ({ resource: r, projectTitle: projectById.get(r.projectId!)?.title ?? "Project" }));

  const total = projectMatches.length + taskMatches.length + peopleMatches.length + fileMatches.length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Results for “${query}”`}
        description={`${total} match${total === 1 ? "" : "es"} across projects you can see.`}
      />
      <SearchForm defaultValue={query} />

      {total === 0 ? (
        <EmptyState
          icon={<Search className="size-5" />}
          title="Nothing found"
          description="Try a different term, or check that you’re a member of the project you’re looking for."
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {projectMatches.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[13px]">
                  <FolderKanban className="size-4" /> Projects <Badge variant="muted">{projectMatches.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {projectMatches.map((p) => (
                  <Link
                    key={p.id}
                    href={`/app/projects/${p.id}`}
                    className="flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[12px] hover:bg-muted/40"
                  >
                    <span className="size-2 rounded-[2px]" style={{ backgroundColor: p.accentColor }} aria-hidden />
                    <span className="min-w-0 flex-1 truncate font-medium">{p.title}</span>
                    <span className="text-[10px] uppercase text-muted-foreground">{p.status.replace("_", " ")}</span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {taskMatches.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[13px]">
                  <FileText className="size-4" /> Tasks <Badge variant="muted">{taskMatches.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {taskMatches.map((t) => (
                  <Link
                    key={t.id}
                    href={`/app/projects/${t.projectId}?tab=tasks&task=${t.id}`}
                    className="flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[12px] hover:bg-muted/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{t.title}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {projectById.get(t.projectId)?.title ?? "Project"}
                      </span>
                    </span>
                    <TaskStatusBadge status={t.status} />
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {peopleMatches.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[13px]">
                  <Users className="size-4" /> People <Badge variant="muted">{peopleMatches.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {peopleMatches.map((u) => (
                  <Link
                    key={u.id}
                    href={`/app/profile/${u.id}`}
                    className="flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[12px] hover:bg-muted/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{u.name}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {u.profession || u.email}
                      </span>
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}

          {fileMatches.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-[13px]">
                  <FileText className="size-4" /> Files <Badge variant="muted">{fileMatches.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {fileMatches.map(({ resource: r, projectTitle }) => (
                  <Link
                    key={r.id}
                    href={`/app/projects/${r.projectId}?tab=resources`}
                    className="flex items-center gap-2 rounded-[4px] border border-border px-3 py-2 text-[12px] hover:bg-muted/40"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{r.title}</span>
                      <span className="block truncate text-[10px] text-muted-foreground">
                        {projectTitle} · {r.kind}
                      </span>
                    </span>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function SearchForm({ defaultValue }: { defaultValue: string }) {
  return (
    <form action="/app/search" className="flex max-w-xl gap-2">
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input name="q" defaultValue={defaultValue} placeholder="Search projects, tasks, people, files…" className="pl-9" />
      </div>
      <Button type="submit">Search</Button>
    </form>
  );
}
