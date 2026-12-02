"use server";

import { revalidatePath } from "next/cache";
import { ok, type ActionResult } from "@/lib/errors";
import { requireUser } from "@/lib/auth/session";
import { parse, runAction } from "@/server/action-utils";
import { personalTodoSchema } from "@/lib/validators";
import type { PersonalTodo } from "@/lib/types";
import {
  createPersonalTodo,
  deletePersonalTodo,
  togglePersonalTodo,
  updatePersonalTodo,
} from "@/server/services/todos";

function refresh() {
  revalidatePath("/app/todos");
  revalidatePath("/app/calendar");
}

export async function createTodoAction(
  input: unknown
): Promise<ActionResult<{ todo: PersonalTodo; clashes: string[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(personalTodoSchema, input);
    const result = await createPersonalTodo(user, data);
    refresh();
    return ok(
      result,
      result.clashes.length
        ? `To-do saved. Heads-up: ${result.clashes.length} clash${result.clashes.length === 1 ? "" : "es"} with your schedule.`
        : "To-do saved."
    );
  });
}

export async function updateTodoAction(
  todoId: string,
  input: unknown
): Promise<ActionResult<{ todo: PersonalTodo; clashes: string[] }>> {
  return runAction(async () => {
    const user = await requireUser();
    const data = parse(personalTodoSchema, input);
    const result = await updatePersonalTodo(user, todoId, data);
    refresh();
    return ok(result, "To-do updated.");
  });
}

export async function toggleTodoAction(todoId: string, done: boolean): Promise<ActionResult<{ todo: PersonalTodo }>> {
  return runAction(async () => {
    const user = await requireUser();
    const todo = await togglePersonalTodo(user, todoId, done);
    refresh();
    return ok({ todo }, done ? "To-do completed." : "To-do reopened.");
  });
}

export async function deleteTodoAction(todoId: string): Promise<ActionResult> {
  return runAction(async () => {
    const user = await requireUser();
    await deletePersonalTodo(user, todoId);
    refresh();
    return ok(undefined, "To-do deleted.");
  });
}
