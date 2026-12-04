import { promises as fs } from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { getStore } from "@/lib/db";
import { r2DownloadUrl } from "@/server/services/r2";
import type { User } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function localMediaDir(): string {
  return path.resolve(process.cwd(), process.env.DATA_DIR ?? ".data", "media");
}

export async function GET(_request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const viewer = await getCurrentUser();
  if (!viewer) return NextResponse.json({ error: "Sign in to view avatars." }, { status: 401 });

  const { userId } = await params;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(userId)) {
    return NextResponse.json({ error: "Avatar not found." }, { status: 404 });
  }

  const user = await getStore().collection<User>("users").get(userId);
  if (!user?.avatarUrl) return NextResponse.json({ error: "Avatar not found." }, { status: 404 });

  const publicId = user.avatarPublicId ?? "";
  if (publicId.startsWith("r2:")) {
    try {
      const url = await r2DownloadUrl(publicId.slice(3), 3600);
      return NextResponse.redirect(url, { headers: { "Cache-Control": "private, max-age=300" } });
    } catch {
      return NextResponse.json({ error: "Avatar is unavailable." }, { status: 410 });
    }
  }
  if (publicId.startsWith("local:")) {
    try {
      const buffer = await fs.readFile(path.join(localMediaDir(), path.basename(publicId.slice(6))));
      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": "image/png",
          "Cache-Control": "private, max-age=300",
          "X-Content-Type-Options": "nosniff",
        },
      });
    } catch {
      return NextResponse.json({ error: "Avatar is unavailable." }, { status: 410 });
    }
  }

  // Externally hosted avatar URLs keep working.
  if (/^https?:\/\//i.test(user.avatarUrl)) {
    return NextResponse.redirect(user.avatarUrl, { headers: { "Cache-Control": "private, max-age=300" } });
  }
  return NextResponse.json({ error: "Avatar is unavailable." }, { status: 404 });
}