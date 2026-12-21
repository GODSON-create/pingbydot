import { createFileRoute } from "@tanstack/react-router";
import {
  handleCreateLiveStreamRequest,
  handleListLiveStreamsRequest,
} from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/streams")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async ({ request }) => handleListLiveStreamsRequest(request),
      POST: async ({ request }) => handleCreateLiveStreamRequest(request),
    },
  },
});
