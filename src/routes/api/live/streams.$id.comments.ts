import { createFileRoute } from "@tanstack/react-router";
import { handleModerateLiveCommentRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams/$id/comments")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      PATCH: async ({ request, params }) => handleModerateLiveCommentRequest(request, params.id),
    },
  },
});
