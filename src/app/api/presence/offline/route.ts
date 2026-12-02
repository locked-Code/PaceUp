import { getCurrentUser } from "@/lib/auth/session";
import { markPresenceOffline } from "@/lib/presence";

export const dynamic = "force-dynamic";

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  await markPresenceOffline(user.id);
  return new Response(null, { status: 204 });
}