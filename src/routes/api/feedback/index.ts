import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  createPrivateFeedbackRecord,
  type FeedbackCategory,
  type FeedbackTriggerContext,
} from "@/lib/feedback-intelligence";

const feedbackSchema = z.object({
  context: z.enum([
    "post_onboarding",
    "first_ping_published",
    "hub_joined",
    "live_session_attended",
    "clips_used",
    "workflow_completed",
    "repeated_technical_errors",
  ] as [FeedbackTriggerContext, ...FeedbackTriggerContext[]]),
  category: z.enum(["usability", "performance", "reliability", "content_discovery", "general"] as [
    FeedbackCategory,
    ...FeedbackCategory[],
  ]),
  rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  comment: z.string().trim().max(1000).optional(),
  productArea: z.string().trim().min(1).max(80),
});

export const Route = createFileRoute("/api/feedback/")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        // Private feedback is never publicly readable via anonymous or unprivileged GET.
        return Response.json(
          { error: "Forbidden: private feedback is restricted to authorized administrators." },
          { status: 403, headers: { "Cache-Control": "private, no-store" } },
        );
      },
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        if (!authHeader.startsWith("Bearer ")) {
          return Response.json({ error: "Authentication required." }, { status: 401 });
        }

        let body: unknown;
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
        }

        const parsed = feedbackSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid feedback payload.", details: parsed.error.flatten() },
            { status: 400 },
          );
        }

        const record = createPrivateFeedbackRecord({
          id: crypto.randomUUID(),
          userId: "authenticated",
          context: parsed.data.context,
          category: parsed.data.category,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
          productArea: parsed.data.productArea,
        });

        return Response.json(
          { accepted: true, id: record.id, visibility: record.visibility },
          { status: 201, headers: { "Cache-Control": "private, no-store" } },
        );
      },
    },
  },
});
