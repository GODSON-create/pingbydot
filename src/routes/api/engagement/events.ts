import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { verifyCallerAuth } from "@/lib/server-auth";
import {
  DEFAULT_ENGAGEMENT_JOURNEYS,
  evaluateEngagementRule,
  type PingEngagementEventType,
} from "@/lib/engagement-engine";

const MAX_BODY_BYTES = 8192;
const RATE_LIMIT_WINDOW_MINUTES = 15;
const RATE_LIMIT_MAX_EVENTS = 30;

/**
 * Only explicitly approved client-reportable events are accepted on this public endpoint.
 * Server-authoritative events (e.g. account_created, email_verified, inactivity_threshold_reached)
 * MUST originate from trusted server-side workflows and are rejected with 403 here.
 */
export const CLIENT_ALLOWED_ENGAGEMENT_EVENTS = [
  "hub_discovered",
  "hub_joined",
  "clip_published",
  "clip_engagement_received",
  "live_session_joined",
  "onboarding_abandoned",
  "repeated_technical_errors",
] as const;

const allKnownEvents: [PingEngagementEventType, ...PingEngagementEventType[]] = [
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
];

const engagementEventSchema = z
  .object({
    eventId: z.string().trim().min(4).max(120),
    type: z.enum(allKnownEvents),
    occurredAt: z.string().datetime().optional(),
    localHour: z.number().int().min(0).max(23).default(12),
    profileCompleted: z.boolean().default(false),
    hasPublishedFirstPing: z.boolean().default(false),
    isCurrentlyActive: z.boolean().default(true),
    engagementOptOut: z.boolean().default(false),
  })
  .strict();

export const Route = createFileRoute("/api/engagement/events")({
  staticData: { sitemap: false },
  server: {
    handlers: {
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

        const parsed = engagementEventSchema.safeParse(body);
        if (!parsed.success) {
          return Response.json(
            { error: "Invalid engagement event payload.", details: parsed.error.flatten() },
            { status: 400 },
          );
        }

        const data = parsed.data;
        if (!(CLIENT_ALLOWED_ENGAGEMENT_EVENTS as readonly string[]).includes(data.type)) {
          return Response.json(
            { error: "Forbidden: server-originated event types cannot be submitted by clients." },
            { status: 403 },
          );
        }

        // Durable DB-backed rate limit
        const windowStart = new Date(
          Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000,
        ).toISOString();
        const { count, error: countError } = await caller.client
          .from("engagement_events")
          .select("id", { count: "exact", head: true })
          .eq("user_id", caller.userId)
          .gte("occurred_at", windowStart);

        if (countError) {
          console.error("[engagement] rate-limit query failed:", countError.code);
          return Response.json({ error: "Could not verify event rate limit." }, { status: 500 });
        }
        if ((count ?? 0) >= RATE_LIMIT_MAX_EVENTS) {
          return Response.json(
            { error: "Rate limit exceeded. Please try again later." },
            { status: 429 },
          );
        }

        // Durable idempotent persistence (user_id derived exclusively from verified JWT)
        const occurredAt = data.occurredAt ?? new Date().toISOString();
        const { error: insertError } = await caller.client.from("engagement_events").insert({
          event_id: data.eventId,
          user_id: caller.userId,
          event_type: data.type,
          occurred_at: occurredAt,
        });

        if (insertError) {
          if (insertError.code === "23505") {
            return Response.json(
              { accepted: true, deduplicated: true, eventId: data.eventId, decisions: [] },
              { status: 200, headers: { "Cache-Control": "no-store" } },
            );
          }
          console.error("[engagement] event persistence failed:", insertError.code);
          return Response.json({ error: "Could not persist engagement event." }, { status: 500 });
        }

        const matchingRules = DEFAULT_ENGAGEMENT_JOURNEYS.filter((r) => r.trigger === data.type);
        const decisions = matchingRules.map((rule) =>
          evaluateEngagementRule(rule, {
            event: {
              eventId: data.eventId,
              userId: caller.userId,
              type: data.type,
              occurredAt,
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

        return Response.json(
          { accepted: true, deduplicated: false, eventId: data.eventId, decisions },
          { status: 202, headers: { "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
