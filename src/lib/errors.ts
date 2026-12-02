export class AppError extends Error {
  code: string;
  status: number;
  constructor(message: string, opts?: { code?: string; status?: number }) {
    super(message);
    this.name = "AppError";
    this.code = opts?.code ?? "app_error";
    this.status = opts?.status ?? 400;
  }
}

export function appError(message: string, code = "app_error", status = 400): AppError {
  return new AppError(message, { code, status });
}

export function errorMessage(err: unknown): string {
  if (err instanceof AppError) return err.message;
  if (err instanceof Error) return err.message;
  return "Something went wrong. Please try again.";
}

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]>; code?: string };

export function ok<T>(data?: T, message?: string): ActionResult<T> {
  return { ok: true, data, message };
}

export function fail(error: string, fieldErrors?: Record<string, string[]>, code?: string): ActionResult<never> {
  return { ok: false, error, fieldErrors, code };
}
