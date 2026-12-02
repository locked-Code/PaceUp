import { getCurrentUser } from "@/lib/auth/session";
import { onlineCoMemberIds } from "@/lib/presence";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const online = await onlineCoMemberIds(user.id);
  return Response.json(
    { online, at: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } }
  );
}