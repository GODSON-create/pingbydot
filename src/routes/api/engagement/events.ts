import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  DEFAULT_ENGAGEMENT_JOURNEYS,
  evaluateEngagementRule,
  type PingEngagementEventType,
} from "@/lib/engagement-engine";

const engagementEventSchema = z.object({
  eventId: z.string().min(4).max(120),
  type: z.enum([
    "account_created",
    "email_verified",
    "profile_completed",
    "first_ping_published",
    "ping_engagement_received",
    "hub_discovered",
    "hub_joined",
    "clip_published",
    "clip_engagement_received",
    "live_session_started",
    "live_session_joined",
    "live_session_ended",
    "important_conversation_received",
    "onboarding_abandoned",
    "repeated_technical_errors",
    "inactivity_threshold_reached",
  ] as [PingEngagementEventType, ...PingEngagementEventType[]]),
  occurredAt: z.string().datetime().optional(),
  localHour: z.number().int().min(0).max(23).default(12),
  profileCompleted: z.boolean().default(false),
  hasPublishedFirstPing: z.boolean().default(false),
  isCurrentlyActive: z.boolean().default(true),
  engagementOptOut: z.boolean().default(false),
});

export const Route = createFileRoute("/api/engagement/events")({
  staticData: { sitemap: false },
  server: {
    handlers: {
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

        const parsed = engagementEventSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid engagement event payload.", details: parsed.error.flatten() },
            { status: 400 },
          );
        }

        const data = parsed.data;
        const matchingRules = DEFAULT_ENGAGEMENT_JOURNEYS.filter((r) => r.trigger === data.type);
        const decisions = matchingRules.map((rule) =>
          evaluateEngagementRule(rule, {
            event: {
              eventId: data.eventId,
              userId: "authenticated",
              type: data.type,
              occurredAt: data.occurredAt ?? new Date().toISOString(),
            },
            preferences: {
              engagementOptOut: data.engagementOptOut,
              disabledChannels: [],
              disabledCategories: [],
              quietHours: { startHourLocal: 22, endHourLocal: 7 },
              maxOptionalMessagesPerDay: 3,
            },
            userState: {
              profileCompleted: data.profileCompleted,
              hasPublishedFirstPing: data.hasPublishedFirstPing,
              isCurrentlyActive: data.isCurrentlyActive,
              localHour: data.localHour,
            },
            recentEventIds: new Set<string>(),
            optionalMessagesSentLast24h: 0,
          }),
        );

        return Response.json({ accepted: true, eventId: data.eventId, decisions }, { status: 202 });
      },
    },
  },
});
