import { createFileRoute } from "@tanstack/react-router";
import {
  handleGetLiveStreamRequest,
  handleTransitionLiveStreamRequest,
} from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams/$id")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request, params }) => handleGetLiveStreamRequest(request, params.id),
      PATCH: async ({ request, params }) => handleTransitionLiveStreamRequest(request, params.id),
    },
  },
});
