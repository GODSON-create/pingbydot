import { createFileRoute } from "@tanstack/react-router";
import { handleLiveStatusRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/status")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => handleLiveStatusRequest(),
    },
  },
});
