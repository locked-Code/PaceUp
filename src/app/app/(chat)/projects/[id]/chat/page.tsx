import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/session";
import { AppError } from "@/lib/errors";
import { getProjectBundle } from "@/server/services/projects";
import { listMessages } from "@/server/services/messaging";
import { ChatView } from "@/components/app/chat-view";

export const metadata: Metadata = { title: "Project chat" };

export default async function ProjectChatPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();

  let bundle: Awaited<ReturnType<typeof getProjectBundle>>;
  try {
    bundle = await getProjectBundle(id, user);
  } catch (error) {
    if (error instanceof AppError) notFound();
    throw error;
  }
  const messages = await listMessages(id, user);
  const members = bundle.members
    .filter((member) => member.status === "active" && member.user)
    .map((member) => ({
      id: member.user!.id,
      name: member.user!.name,
      email: member.user!.email,
      avatarUrl: member.user!.avatarUrl ?? null,
    }));

  return (
    <ChatView
      projectId={id}
      projectTitle={bundle.project.title}
      messages={messages}
      currentUserId={user.id}
      canPost={bundle.capabilities.includes("chat.post")}
      members={members}
      fullscreen
    />
  );
}
