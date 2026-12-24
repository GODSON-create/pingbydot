import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockVerifyCallerAuth = vi.fn();

vi.mock("@/lib/server-auth", () => ({
  verifyCallerAuth: (...args: unknown[]) => mockVerifyCallerAuth(...args),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: unknown) => ({ options }),
}));

import { Route as EngagementRoute } from "@/routes/api/engagement/events";
import { Route as FeedbackRoute } from "@/routes/api/feedback/index";

type RouteHandlers = {
  GET?: (ctx: { request: Request }) => Promise<Response>;
  POST?: (ctx: { request: Request }) => Promise<Response>;
};

function getHandlers(route: unknown): RouteHandlers {
  return (route as { options: { server: { handlers: RouteHandlers } } }).options.server.handlers;
}

function makeMockSupabase(opts: {
  count?: number;
  countError?: { code: string } | null;
  insertError?: { code: string } | null;
}) {
  const insertedRows: unknown[] = [];
  const client = {
    from: () => ({
      select: () => ({
        eq: () => ({
          gte: async () => ({
            count: opts.count ?? 0,
            error: opts.countError ?? null,
          }),
        }),
      }),
      insert: async (row: unknown) => {
        insertedRows.push(row);
        return { error: opts.insertError ?? null };
      },
    }),
  };
  return { client, insertedRows };
}

describe("Stage 3 — P0 Authentication, Persistence, Rate Limiting & Migration 0057 Security", () => {
  beforeEach(() => {
    mockVerifyCallerAuth.mockReset();
  });

  describe("POST /api/engagement/events", () => {
    const post = getHandlers(EngagementRoute).POST!;

    it("returns 401 for missing or fabricated Bearer tokens before body parsing", async () => {
      mockVerifyCallerAuth.mockResolvedValue(null);

      const noAuthRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: "{bad-json",
        }),
      });
      expect(noAuthRes.status).toBe(401);

      const fakeAuthRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          headers: { Authorization: "Bearer fabricated-invalid-token-1234567890" },
          body: "{bad-json",
        }),
      });
      expect(fakeAuthRes.status).toBe(401);
    });

    it("rejects server-originated event types with 403 and body-supplied user_id with 400", async () => {
      const { client } = makeMockSupabase({});
      mockVerifyCallerAuth.mockResolvedValue({ client, userId: "user-verified-1" });

      const serverEventRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          headers: { Authorization: "Bearer valid-jwt-token-1234567890" },
          body: JSON.stringify({ eventId: "evt-001", type: "email_verified" }),
        }),
      });
      expect(serverEventRes.status).toBe(403);

      const spoofedUserRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          headers: { Authorization: "Bearer valid-jwt-token-1234567890" },
          body: JSON.stringify({
            eventId: "evt-002",
            type: "hub_joined",
            user_id: "victim-user-id",
          }),
        }),
      });
      expect(spoofedUserRes.status).toBe(400);
    });

    it("rejects oversized payloads (400), enforces rate limits (429), handles idempotency (200), and never returns success on DB error (500)", async () => {
      const { client: okClient, insertedRows } = makeMockSupabase({});
      mockVerifyCallerAuth.mockResolvedValue({ client: okClient, userId: "user-verified-1" });

      // Oversized payload
      const bigRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: "x".repeat(9000),
        }),
      });
      expect(bigRes.status).toBe(400);

      // Valid submission persists with verified user_id
      const okRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: JSON.stringify({ eventId: "evt-003", type: "hub_joined" }),
        }),
      });
      expect(okRes.status).toBe(202);
      expect(insertedRows).toHaveLength(1);
      expect((insertedRows[0] as { user_id: string }).user_id).toBe("user-verified-1");

      // Rate limit exceeded
      const { client: rateLimited } = makeMockSupabase({ count: 30 });
      mockVerifyCallerAuth.mockResolvedValue({ client: rateLimited, userId: "user-verified-1" });
      const rlRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: JSON.stringify({ eventId: "evt-004", type: "hub_joined" }),
        }),
      });
      expect(rlRes.status).toBe(429);

      // Duplicate event_id conflict -> idempotent 200
      const { client: dupClient } = makeMockSupabase({ insertError: { code: "23505" } });
      mockVerifyCallerAuth.mockResolvedValue({ client: dupClient, userId: "user-verified-1" });
      const dupRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: JSON.stringify({ eventId: "evt-003", type: "hub_joined" }),
        }),
      });
      expect(dupRes.status).toBe(200);
      expect(await dupRes.json()).toMatchObject({ accepted: true, deduplicated: true });

      // DB failure -> 500
      const { client: errClient } = makeMockSupabase({ insertError: { code: "42P01" } });
      mockVerifyCallerAuth.mockResolvedValue({ client: errClient, userId: "user-verified-1" });
      const errRes = await post({
        request: new Request("https://justping.cv/api/engagement/events", {
          method: "POST",
          body: JSON.stringify({ eventId: "evt-005", type: "hub_joined" }),
        }),
      });
      expect(errRes.status).toBe(500);
    });
  });

  describe("GET & POST /api/feedback/", () => {
    const get = getHandlers(FeedbackRoute).GET!;
    const post = getHandlers(FeedbackRoute).POST!;

    it("denies public GET with 403 and rejects missing/fabricated Bearer tokens with 401", async () => {
      const getRes = await get({ request: new Request("https://justping.cv/api/feedback/") });
      expect(getRes.status).toBe(403);
      expect(getRes.headers.get("Cache-Control")).toBe("private, no-store");

      mockVerifyCallerAuth.mockResolvedValue(null);
      const fakeRes = await post({
        request: new Request("https://justping.cv/api/feedback/", {
          method: "POST",
          headers: { Authorization: "Bearer fabricated-token-1234567890" },
          body: "{bad",
        }),
      });
      expect(fakeRes.status).toBe(401);
    });

    it("persists verified feedback (201), enforces rate limits (429), and returns 500 on DB failure", async () => {
      const { client: okClient, insertedRows } = makeMockSupabase({});
      mockVerifyCallerAuth.mockResolvedValue({ client: okClient, userId: "user-verified-2" });

      const okRes = await post({
        request: new Request("https://justping.cv/api/feedback/", {
          method: "POST",
          body: JSON.stringify({
            context: "first_ping_published",
            category: "usability",
            rating: 5,
            comment: "Great experience",
            productArea: "composer",
          }),
        }),
      });
      expect(okRes.status).toBe(201);
      expect(insertedRows).toHaveLength(1);
      expect(insertedRows[0]).toMatchObject({
        user_id: "user-verified-2",
        visibility: "private_admin_only",
      });

      const { client: limited } = makeMockSupabase({ count: 5 });
      mockVerifyCallerAuth.mockResolvedValue({ client: limited, userId: "user-verified-2" });
      const rlRes = await post({
        request: new Request("https://justping.cv/api/feedback/", {
          method: "POST",
          body: JSON.stringify({
            context: "hub_joined",
            category: "general",
            rating: 4,
            productArea: "hubs",
          }),
        }),
      });
      expect(rlRes.status).toBe(429);

      const { client: failClient } = makeMockSupabase({ insertError: { code: "42P01" } });
      mockVerifyCallerAuth.mockResolvedValue({ client: failClient, userId: "user-verified-2" });
      const failRes = await post({
        request: new Request("https://justping.cv/api/feedback/", {
          method: "POST",
          body: JSON.stringify({
            context: "hub_joined",
            category: "general",
            rating: 4,
            productArea: "hubs",
          }),
        }),
      });
      expect(failRes.status).toBe(500);
    });
  });

  describe("Migration 0057 Hardening Checks", () => {
    it("revokes anon access and enables RLS on all four new tables without touching 0055/0056 tables", () => {
      const sql = readFileSync(
        resolve(process.cwd(), "drizzle/migrations/0057_engagement_and_feedback_foundation.sql"),
        "utf8",
      );
      for (const table of [
        "public.engagement_events",
        "public.user_communication_preferences",
        "public.engagement_deliveries",
        "public.user_feedback",
      ]) {
        expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
        expect(sql).toContain(`REVOKE ALL ON ${table} FROM anon;`);
      }
      expect(sql).not.toContain("dot_credits");
      expect(sql).not.toContain("live_streams");
    });
  });
});
