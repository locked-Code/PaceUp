import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { runAction } from "@/server/action-utils";
import { uploadProjectFile } from "@/server/services/resource-upload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streamed-upload endpoint used by the browser so it can show a real percent
 * while the file is in flight. The same service backs the server action.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to upload files." }, { status: 401 });

  const { id } = await params;
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Upload could not be read." }, { status: 400 });
  }
  form.set("projectId", id);

  const result = await runAction(() => uploadProjectFile(user, form));
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
