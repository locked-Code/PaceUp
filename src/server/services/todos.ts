import { getStore } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { nowIso } from "@/lib/utils";
import { rangesOverlap, toIsoStamp } from "@/lib/scheduling";
import type { PersonalTodo, Project, ProjectMember, Task, User } from "@/lib/types";

export interface TodoInput {
  title: string;
  links: string[];
  startDate: string;
  startTime: string;
  dueDate?: string | null;
  dueTime?: string;
}

function windowOf(input: TodoInput): { start: string; end: string } {
  const start = toIsoStamp(input.startDate, input.startTime);
  const end = input.dueDate ? toIsoStamp(input.dueDate, input.dueTime ?? "23:59") : new Date(new Date(start).getTime() + 60 * 60_000).toISOString();
  return { start, end };
}

export async function listPersonalTodos(user: User): Promise<PersonalTodo[]> {
  const rows = await getStore()
    .collection<PersonalTodo>("personal_todos")
    .find({ where: { userId: user.id } });
  return rows.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Advisory only — a clash never blocks saving a private to-do. */
export async function findTodoClashes(
  user: User,
  window: { start: string; end: string },
  excludeId?: string
): Promise<string[]> {
  const db = getStore();
  const [todos, memberships] = await Promise.all([
    db.collection<PersonalTodo>("personal_todos").find({ where: { userId: user.id } }),
    db.collection<ProjectMember>("project_members").find({ where: { userId: user.id, status: "active" } }),
  ]);
  const clashes: string[] = [];

  for (const todo of todos) {
    if (todo.id === excludeId) continue;
    const todoEnd = todo.dueDate ?? new Date(new Date(todo.startDate).getTime() + 60 * 60_000).toISOString();
    if (rangesOverlap({ startDate: window.start, endDate: window.end }, { startDate: todo.startDate, endDate: todoEnd })) {
      clashes.push(`Your to-do “${todo.title}” overlaps this time.`);
    }
  }

  const projectIds = memberships.map((row) => row.projectId);
  if (projectIds.length) {
    const [projects, tasks] = await Promise.all([
      db.collection<Project>("projects").find(),
      Promise.all(projectIds.map((projectId) => db.collection<Task>("tasks").find({ where: { projectId } }))).then((rows) => rows.flat()),
    ]);
    const projectById = new Map(projects.map((project) => [project.id, project]));
    for (const task of tasks) {
      if (!task.assigneeIds.includes(user.id)) continue;
      if (["approved", "cancelled"].includes(task.status)) continue;
      if (rangesOverlap({ startDate: window.start, endDate: window.end }, { startDate: task.startDate, endDate: task.dueDate })) {
        clashes.push(`Task “${task.title}” in ${projectById.get(task.projectId)?.title ?? "a project"} overlaps this time.`);
      }
    }
  }

  return clashes.slice(0, 6);
}

export async function createPersonalTodo(
  user: User,
  input: TodoInput
): Promise<{ todo: PersonalTodo; clashes: string[] }> {
  const db = getStore();
  const window = windowOf(input);
  const clashes = await findTodoClashes(user, window);
  const now = nowIso();
  const todo: PersonalTodo = {
    id: crypto.randomUUID(),
    userId: user.id,
    title: input.title.trim(),
    links: input.links.map((link) => link.trim()).filter(Boolean),
    startDate: window.start,
    dueDate: input.dueDate ? window.end : null,
    done: false,
    completedAt: null,
    createdAt: now,
    updatedAt: now,
  };
  await db.collection<PersonalTodo>("personal_todos").insert(todo);
  return { todo, clashes };
}

export async function updatePersonalTodo(
  user: User,
  id: string,
  input: TodoInput
): Promise<{ todo: PersonalTodo; clashes: string[] }> {
  const db = getStore();
  const existing = await db.collection<PersonalTodo>("personal_todos").get(id);
  if (!existing || existing.userId !== user.id) throw new AppError("To-do not found.", { status: 404 });
  const window = windowOf(input);
  const clashes = await findTodoClashes(user, window, id);
  const updated = (await db.collection<PersonalTodo>("personal_todos").update(id, {
    title: input.title.trim(),
    links: input.links.map((link) => link.trim()).filter(Boolean),
    startDate: window.start,
    dueDate: input.dueDate ? window.end : null,
    updatedAt: nowIso(),
  }))!;
  return { todo: updated, clashes };
}

export async function togglePersonalTodo(user: User, id: string, done: boolean): Promise<PersonalTodo> {
  const db = getStore();
  const existing = await db.collection<PersonalTodo>("personal_todos").get(id);
  if (!existing || existing.userId !== user.id) throw new AppError("To-do not found.", { status: 404 });
  return (await db.collection<PersonalTodo>("personal_todos").update(id, {
    done,
    completedAt: done ? nowIso() : null,
    updatedAt: nowIso(),
  }))!;
}

export async function deletePersonalTodo(user: User, id: string): Promise<void> {
  const db = getStore();
  const existing = await db.collection<PersonalTodo>("personal_todos").get(id);
  if (!existing || existing.userId !== user.id) throw new AppError("To-do not found.", { status: 404 });
  await db.collection<PersonalTodo>("personal_todos").remove(id);
}
