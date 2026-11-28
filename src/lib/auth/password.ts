import bcrypt from "bcryptjs";
import { z } from "zod";
import { passwordSchema } from "@/lib/validators";

const ROUNDS = 12;

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, ROUNDS);
}

export async function verifyPassword(plain: string, hash: string | null | undefined): Promise<boolean> {
  if (!hash) return false;
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}

export function passwordIssues(plain: string): string[] {
  const result = passwordSchema.safeParse(plain);
  if (result.success) return [];
  return result.error.issues.map((i) => i.message);
}

export function validatePassword(plain: string): void {
  passwordSchema.parse(plain);
}

export { z };
