import { createFileRoute } from "@tanstack/react-router";
import { handleLiveHeartbeatRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams/$id/heartbeat")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request, params }) => handleLiveHeartbeatRequest(request, params.id),
    },
  },
});
