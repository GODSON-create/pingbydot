import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyCallerAuth } from "@/lib/server-auth";
import {
  createPrivateFeedbackRecord,
  type FeedbackCategory,
  type FeedbackTriggerContext,
} from "@/lib/feedback-intelligence";

const MAX_BODY_BYTES = 4096;
const RATE_LIMIT_WINDOW_HOURS = 24;
const RATE_LIMIT_MAX_SUBMISSIONS = 5;

const feedbackSchema = z
  .object({
    context: z.enum([
      "post_onboarding",
      "first_ping_published",
      "hub_joined",
      "live_session_attended",
      "clips_used",
      "workflow_completed",
      "repeated_technical_errors",
    ] as [FeedbackTriggerContext, ...FeedbackTriggerContext[]]),
    category: z.enum([
      "usability",
      "performance",
      "reliability",
      "content_discovery",
      "general",
    ] as [FeedbackCategory, ...FeedbackCategory[]]),
    rating: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    comment: z.string().trim().max(1000).optional(),
    productArea: z.string().trim().min(1).max(80),
  })
  .strict();

export const Route = createFileRoute("/api/feedback/")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        // Private feedback is never readable via public or unprivileged GET.
        return Response.json(
          { error: "Forbidden: private feedback is restricted to authorized administrators." },
          { status: 403, headers: { "Cache-Control": "private, no-store" } },
        );
      },
      POST: async ({ request }) => {
        const caller = await verifyCallerAuth(request);
        if (!caller) {
          return Response.json(
            { error: "Authentication required." },
            { status: 401, headers: { "Cache-Control": "no-store" } },
          );
        }

        const rawText = await request.text();
        if (rawText.length > MAX_BODY_BYTES) {
          return Response.json({ error: "Payload too large." }, { status: 400 });
        }

        let body: unknown;
        try {
          body = JSON.parse(rawText);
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

        // Durable DB-backed rate limit
        const windowStart = new Date(
          Date.now() - RATE_LIMIT_WINDOW_HOURS * 60 * 60 * 1000,
        ).toISOString();
        const { count, error: countError } = await caller.client
          .from("user_feedback")
          .select("id", { count: "exact", head: true })
          .eq("user_id", caller.userId)
          .gte("created_at", windowStart);

        if (countError) {
          console.error("[feedback] rate-limit query failed:", countError.code);
          return Response.json({ error: "Could not verify feedback rate limit." }, { status: 500 });
        }
        if ((count ?? 0) >= RATE_LIMIT_MAX_SUBMISSIONS) {
          return Response.json(
            { error: "Feedback submission limit reached. Please try again tomorrow." },
            { status: 429 },
          );
        }

        const record = createPrivateFeedbackRecord({
          id: crypto.randomUUID(),
          userId: caller.userId,
          context: parsed.data.context,
          category: parsed.data.category,
          rating: parsed.data.rating,
          comment: parsed.data.comment,
          productArea: parsed.data.productArea,
        });

        const { error: insertError } = await caller.client.from("user_feedback").insert({
          id: record.id,
          user_id: caller.userId,
          context: record.context,
          category: record.category,
          rating: record.rating,
          comment: record.comment ?? null,
          product_area: record.productArea,
          visibility: record.visibility,
        });

        if (insertError) {
          console.error("[feedback] persistence failed:", insertError.code);
          return Response.json({ error: "Could not store feedback." }, { status: 500 });
        }

        return Response.json(
          { accepted: true, id: record.id, visibility: record.visibility },
          { status: 201, headers: { "Cache-Control": "private, no-store" } },
        );
      },
    },
  },
});
