import type { ZodTypeAny, z } from "zod";
import { AppError } from "@/lib/errors";
import { fail, type ActionResult } from "@/lib/errors";

export function isNextControlError(err: unknown): boolean {
  const digest = (err as { digest?: string } | null)?.digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_NOT_FOUND"));
}

export async function runAction<T>(fn: () => Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  try {
    return await fn();
  } catch (err) {
    if (isNextControlError(err)) throw err;
    if (err instanceof AppError) {
      return fail(err.message, (err as AppError & { fieldErrors?: Record<string, string[]> }).fieldErrors, err.code);
    }
    console.error("[paceup:action]", err);
    const message = err instanceof Error ? err.message : "Unexpected error";
    return fail(message || "Something went wrong. Please try again.");
  }
}

export function parse<T extends ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "form";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    throw new AppError(Object.values(fieldErrors)[0]?.[0] ?? "Please check the form and try again.", {
      status: 422,
      code: "validation",
    });
  }
  return result.data;
}

export function parseWithFields<T extends ZodTypeAny>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const map: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = issue.path.join(".") || "form";
      if (!map[key]) map[key] = issue.message;
    }
    throw Object.assign(
      new AppError(result.error.issues[0]?.message ?? "Please check the form.", { status: 422, code: "validation" }),
      { fieldErrors: map }
    );
  }
  return result.data;
}

export function zodFields(err: unknown): Record<string, string[]> | undefined {
  return (err as { fieldErrors?: Record<string, string[]> })?.fieldErrors;
}
