import { createFileRoute } from "@tanstack/react-router";
import { handleLiveParticipantActionRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams/$id/participants")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request, params }) => handleLiveParticipantActionRequest(request, params.id),
    },
  },
});
