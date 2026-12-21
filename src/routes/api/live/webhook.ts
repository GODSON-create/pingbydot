import { createFileRoute } from "@tanstack/react-router";
import { handleLiveKitWebhookRequest } from "@/lib/live/live-server";

export const Route = createFileRoute("/api/live/webhook")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => handleLiveKitWebhookRequest(request),
    },
  },
});
