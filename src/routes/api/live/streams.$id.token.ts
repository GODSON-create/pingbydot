import { createFileRoute } from "@tanstack/react-router";
import { handleMintLiveTokenRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams/$id/token")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request, params }) => handleMintLiveTokenRequest(request, params.id),
    },
  },
});
