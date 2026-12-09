import { createFileRoute } from "@tanstack/react-router";
import { MessagesWorkspace } from "@/components/messages/MessagesWorkspace";
import { pageHead } from "@/lib/site";

interface ChatsSearchParams {
  conversationId?: string | undefined;
  userId?: string | undefined;
}

export const Route = createFileRoute("/chats")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): ChatsSearchParams => ({
    conversationId:
      typeof search["conversationId"] === "string"
        ? (search["conversationId"] as string)
        : undefined,
    userId: typeof search["userId"] === "string" ? (search["userId"] as string) : undefined,
  }),
  head: () =>
    pageHead({
      title: "Chats — Ping by DOT",
      description: "Private direct and group conversations inside your Ping application.",
      path: "/chats",
    }),
  component: ChatsPage,
});

function ChatsPage() {
  const search = Route.useSearch();

  return (
    <MessagesWorkspace
      basePath="/chats"
      conversationId={search.conversationId}
      userIdParam={search.userId}
    />
  );
}
