import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { nowIso } from "@/lib/utils";
import { logAudit } from "@/server/access";
import { mediaProvider } from "@/server/services/storage";
import { deleteR2File, saveR2File } from "@/server/services/r2";
import type { User } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED = /^image\/(png|jpeg|webp)$/i;
const MAX_BYTES = 2 * 1024 * 1024;

function localMediaDir(): string {
  return path.resolve(process.cwd(), process.env.DATA_DIR ?? ".data", "media");
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, error: "Upload could not be read." }, { status: 400 });
  }
  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Choose an image." }, { status: 400 });
  }
  if (!ALLOWED.test(file.type)) {
    return NextResponse.json({ ok: false, error: "Use a PNG, JPEG or WebP image." }, { status: 415 });
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ ok: false, error: "That image is larger than 2 MB." }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const version = Date.now().toString(36);
  const store = getStore();
  const previous = user.avatarPublicId ?? null;
  let publicId: string;

  if (mediaProvider() === "r2") {
    const objectPath = `paceup/avatars/${user.id}-${version}.png`;
    await saveR2File(buffer, objectPath, "image/png");
    publicId = `r2:${objectPath}`;
    if (previous?.startsWith("r2:") && previous !== publicId) {
      await deleteR2File(previous.slice(3)).catch(() => undefined);
    }
  } else {
    const dir = localMediaDir();
    await fs.mkdir(dir, { recursive: true });
    const storedName = `avatar-${user.id}-${version}.png`;
    await fs.writeFile(path.join(dir, storedName), buffer);
    publicId = `local:${storedName}`;
    if (previous?.startsWith("local:")) {
      await fs.unlink(path.join(dir, path.basename(previous.slice(6)))).catch(() => undefined);
    }
  }

  const url = `/api/profile/avatar/${user.id}?v=${version}`;
  await store.collection<User>("users").update(user.id, {
    avatarUrl: url,
    avatarPublicId: publicId,
    updatedAt: nowIso(),
  });
  await logAudit({
    actor: user,
    action: "profile.avatar.updated",
    targetType: "user",
    targetId: user.id,
    meta: { provider: publicId.startsWith("r2:") ? "r2" : "local", sizeBytes: buffer.byteLength },
  });
  return NextResponse.json({ ok: true, url });
}

export async function DELETE() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in first." }, { status: 401 });
  const previous = user.avatarPublicId ?? null;
  if (previous?.startsWith("r2:")) await deleteR2File(previous.slice(3)).catch(() => undefined);
  if (previous?.startsWith("local:")) {
    await fs.unlink(path.join(localMediaDir(), path.basename(previous.slice(6)))).catch(() => undefined);
  }
  await getStore().collection<User>("users").update(user.id, {
    avatarUrl: null,
    avatarPublicId: null,
    updatedAt: nowIso(),
  });
  await logAudit({ actor: user, action: "profile.avatar.removed", targetType: "user", targetId: user.id });
  return NextResponse.json({ ok: true });
}