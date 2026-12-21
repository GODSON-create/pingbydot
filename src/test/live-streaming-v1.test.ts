// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { canTransitionLiveStatus } from "@/lib/live/types";
import { createLiveKitProviderAdapter, getLiveKitStatus } from "@/lib/live/provider.server";
import {
  handleCreateLiveStreamRequest,
  handleListLiveStreamsRequest,
  handleMintLiveTokenRequest,
  handleTransitionLiveStreamRequest,
  resolveLiveSupabaseUrl,
  type LiveServerDeps,
} from "@/lib/live/live-server";

function createFakeSupabase(seed: {
  streams?: Record<string, any>[];
  participants?: Record<string, any>[];
  blocks?: Record<string, any>[];
  follows?: Record<string, any>[];
  hubMembers?: Record<string, any>[];
  roles?: Record<string, any>[];
}) {
  const streams = [...(seed.streams ?? [])];
  const participants = [...(seed.participants ?? [])];
  const blocks = [...(seed.blocks ?? [])];
  const follows = [...(seed.follows ?? [])];
  const hubMembers = [...(seed.hubMembers ?? [])];
  const roles = [...(seed.roles ?? [])];

  const matchRow = (row: Record<string, any>, filters: Array<[string, any]>) =>
    filters.every(([k, v]) => row[k] === v);

  return {
    streams,
    participants,
    rpc: vi.fn().mockResolvedValue({ data: 1, error: null }),
    from: (table: string) => {
      const store =
        table === "live_streams"
          ? streams
          : table === "live_stream_participants"
            ? participants
            : table === "blocks"
              ? blocks
              : table === "follows"
                ? follows
                : table === "hub_members"
                  ? hubMembers
                  : table === "user_roles"
                    ? roles
                    : [];

      const filters: Array<[string, any]> = [];
      let orExpr: string | null = null;
      let patchObj: Record<string, any> | null = null;
      let insertedRow: Record<string, any> | null = null;

      const execSelect = () =>
        store.filter((row) => {
          if (!matchRow(row, filters)) return false;
          if (orExpr && table === "blocks") {
            return blocks.some(
              (b) =>
                b === row &&
                orExpr!.includes(`blocker_id.eq.${b["blocker_id"]},blocked_id.eq.${b["blocked_id"]}`),
            );
          }
          return true;
        });

      const chain: Record<string, any> = {
        select: () => chain,
        eq: (k: string, v: any) => {
          filters.push([k, v]);
          return chain;
        },
        in: (k: string, vals: any[]) => {
          const hit = store.filter((r) => vals.includes(r[k]) && matchRow(r, filters));
          return {
            limit: async () => ({ data: hit, error: null }),
          };
        },
        or: (expr: string) => {
          orExpr = expr;
          return chain;
        },
        limit: async () => ({ data: execSelect(), error: null }),
        maybeSingle: async () => ({ data: execSelect()[0] ?? null, error: null }),
        single: async () => {
          if (insertedRow) return { data: insertedRow, error: null };
          if (patchObj) {
            const target = execSelect()[0];
            if (!target) return { data: null, error: new Error("Not found") };
            Object.assign(target, patchObj);
            return { data: target, error: null };
          }
          return { data: execSelect()[0] ?? null, error: null };
        },
        insert: (row: Record<string, any>) => {
          insertedRow = { ...row };
          store.push(insertedRow);
          return chain;
        },
        update: (patch: Record<string, any>) => {
          patchObj = patch;
          return chain;
        },
        upsert: async (row: Record<string, any>) => {
          const existing = store.find(
            (r) => r["stream_id"] === row["stream_id"] && r["user_id"] === row["user_id"],
          );
          if (existing) Object.assign(existing, row);
          else store.push({ ...row });
          return { data: row, error: null };
        },
        delete: () => ({
          eq: async () => ({ error: null }),
        }),
      };
      return chain;
    },
  };
}

describe("Ping Live V1 — Lifecycle, LiveKit Token Security & Authorization", () => {
  it("enforces strict stream lifecycle state machine idle -> preparing -> live -> ending -> ended", () => {
    expect(canTransitionLiveStatus("idle", "preparing")).toBe(true);
    expect(canTransitionLiveStatus("preparing", "live")).toBe(true);
    expect(canTransitionLiveStatus("live", "ending")).toBe(true);
    expect(canTransitionLiveStatus("ending", "ended")).toBe(true);
    // Disallow illegal backwards/skip transitions
    expect(canTransitionLiveStatus("idle", "live")).toBe(false);
    expect(canTransitionLiveStatus("ended", "live")).toBe(false);
    expect(canTransitionLiveStatus("ended", "preparing")).toBe(false);
  });

  it("reports missing LiveKit credentials honestly (never simulates a live connection)", async () => {
    const status = getLiveKitStatus({});
    expect(status.configured).toBe(false);
    expect(status.missingEnv).toEqual(["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]);

    const db = createFakeSupabase({
      streams: [
        {
          id: "stream-1",
          host_id: "host-1",
          hub_id: null,
          title: "Test Broadcast",
          description: "",
          cover_image_url: null,
          visibility: "public",
          status: "live",
          provider: "livekit",
          room_name: "ping-live-stream-1",
          allow_comments: true,
          allow_cohosts: true,
          viewer_count: 0,
          peak_viewer_count: 0,
        },
      ],
    });

    const res = await handleMintLiveTokenRequest(
      new Request("https://justping.cv/api/live/streams/stream-1/token", { method: "POST" }),
      "stream-1",
      {
        getServiceSupabase: () => db as any,
        authenticateRequest: async () => ({
          userId: "host-1",
          username: "host",
          displayName: "Host",
        }),
        getEnv: () => ({}),
      },
    );
    expect(res.status).toBe(503);
    const body = (await res.json()) as { code: string; missingEnv: string[] };
    expect(body.code).toBe("LIVE_PROVIDER_NOT_CONFIGURED");
    expect(body.missingEnv).toContain("LIVEKIT_URL");
  });

  it("mints real short-lived LiveKit JWT tokens with least-privilege grants (viewer cannot publish; host/cohost can)", async () => {
    const adapter = createLiveKitProviderAdapter({
      LIVEKIT_URL: "wss://ping-test.livekit.cloud",
      LIVEKIT_API_KEY: "APIkeyTest123456",
      LIVEKIT_API_SECRET: "SuperSecretLiveKitSigningKeyForTests123456789",
    });

    const hostMint = await adapter.mintToken({
      roomName: "ping-live-room-1",
      identity: "host-1",
      name: "Ada Host",
      role: "host",
      canPublish: true,
      ttlSeconds: 900,
    });
    const viewerMint = await adapter.mintToken({
      roomName: "ping-live-room-1",
      identity: "viewer-1",
      name: "Kofi Viewer",
      role: "viewer",
      canPublish: true, // Adapter MUST still clamp viewers to canPublish=false
      ttlSeconds: 600,
    });

    const decodePayload = (jwt: string) =>
      JSON.parse(Buffer.from(jwt.split(".")[1]!, "base64url").toString("utf8"));

    const hostPayload = decodePayload(hostMint.token);
    const viewerPayload = decodePayload(viewerMint.token);

    expect(hostPayload.video.room).toBe("ping-live-room-1");
    expect(hostPayload.video.canPublish).toBe(true);
    expect(hostPayload.video.roomAdmin).toBe(false);
    expect(viewerPayload.video.canPublish).toBe(false);
    expect(viewerPayload.video.canSubscribe).toBe(true);
    expect(viewerMint.expiresInSeconds).toBe(600);
  });

  it("blocks unauthorized users from minting tokens on private streams and blocks non-hosts from transitioning state", async () => {
    const db = createFakeSupabase({
      streams: [
        {
          id: "stream-priv",
          host_id: "host-1",
          hub_id: null,
          title: "Private Roundtable",
          description: "",
          cover_image_url: null,
          visibility: "private",
          status: "live",
          provider: "livekit",
          room_name: "ping-live-priv",
          allow_comments: true,
          allow_cohosts: true,
          viewer_count: 0,
          peak_viewer_count: 0,
        },
      ],
      participants: [
        {
          stream_id: "stream-priv",
          user_id: "cohost-1",
          role: "cohost",
          state: "invited",
          can_publish: true,
        },
      ],
    });

    const provider = createLiveKitProviderAdapter({
      LIVEKIT_URL: "wss://ping-test.livekit.cloud",
      LIVEKIT_API_KEY: "APIkeyTest123456",
      LIVEKIT_API_SECRET: "SuperSecretLiveKitSigningKeyForTests123456789",
    });

    const makeDeps = (userId: string | null): LiveServerDeps => ({
      getServiceSupabase: () => db as any,
      provider,
      authenticateRequest: async () =>
        userId ? { userId, username: userId, displayName: userId } : null,
    });

    // Unauthenticated denied (401)
    const anonRes = await handleMintLiveTokenRequest(
      new Request("https://justping.cv/api/live/streams/stream-priv/token", { method: "POST" }),
      "stream-priv",
      makeDeps(null),
    );
    expect(anonRes.status).toBe(401);

    // Uninvited stranger denied (403)
    const strangerRes = await handleMintLiveTokenRequest(
      new Request("https://justping.cv/api/live/streams/stream-priv/token", { method: "POST" }),
      "stream-priv",
      makeDeps("stranger-1"),
    );
    expect(strangerRes.status).toBe(403);

    // Invited co-host succeeds and receives canPublish=true
    const cohostRes = await handleMintLiveTokenRequest(
      new Request("https://justping.cv/api/live/streams/stream-priv/token", { method: "POST" }),
      "stream-priv",
      makeDeps("cohost-1"),
    );
    expect(cohostRes.status).toBe(200);
    const cohostBody = (await cohostRes.json()) as { role: string; canPublish: boolean };
    expect(cohostBody.role).toBe("cohost");
    expect(cohostBody.canPublish).toBe(true);

    // Non-host cannot end broadcast
    const spoofEndRes = await handleTransitionLiveStreamRequest(
      new Request("https://justping.cv/api/live/streams/stream-priv", {
        method: "PATCH",
        body: JSON.stringify({ status: "ended" }),
      }),
      "stream-priv",
      makeDeps("stranger-1"),
    );
    expect(spoofEndRes.status).toBe(403);
  });

  it("creates new stream in idle status (never live before real provider preparation)", async () => {
    const db = createFakeSupabase({});
    const res = await handleCreateLiveStreamRequest(
      new Request("https://justping.cv/api/live/streams", {
        method: "POST",
        body: JSON.stringify({ title: "Builder Demo Day", visibility: "public" }),
      }),
      {
        getServiceSupabase: () => db as any,
        authenticateRequest: async () => ({
          userId: "host-1",
          username: "ada",
          displayName: "Ada",
        }),
        getEnv: () => ({}),
      },
    );
    expect(res.status).toBe(201);
    const body = (await res.json()) as { stream: { status: string; room_name: string } };
    expect(body.stream.status).toBe("idle");
    expect(body.stream.room_name).toMatch(/^ping-live-/);
  });

  it("prefers SUPABASE_URL over VITE_SUPABASE_URL for server database clients", () => {
    expect(
      resolveLiveSupabaseUrl({
        SUPABASE_URL: "https://xyytlamiqsyrbvrjsloz.supabase.co",
        VITE_SUPABASE_URL: "https://exlttyafomvqfwgzzjrm.supabase.co",
      }),
    ).toBe("https://xyytlamiqsyrbvrjsloz.supabase.co");

    expect(
      resolveLiveSupabaseUrl({
        VITE_SUPABASE_URL: "https://xyytlamiqsyrbvrjsloz.supabase.co",
      }),
    ).toBe("https://xyytlamiqsyrbvrjsloz.supabase.co");

    expect(resolveLiveSupabaseUrl({})).toBeUndefined();
  });

  it("logs sanitized server-side diagnostics for plain PostgREST errors without leaking them publicly", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const failingDb = {
        rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
        from: () => {
          const chain: Record<string, any> = {
            select: () => chain,
            order: () => chain,
            limit: () => chain,
            in: async () => ({
              data: null,
              error: {
                code: "42P01",
                message: 'relation "public.live_streams" does not exist',
              },
            }),
          };
          return chain;
        },
      };

      const res = await handleListLiveStreamsRequest(
        new Request("https://justping.cv/api/live/streams"),
        {
          getServiceSupabase: () => failingDb as any,
          authenticateRequest: async () => null,
          getEnv: () => ({
            SUPABASE_URL: "https://xyytlamiqsyrbvrjsloz.supabase.co",
            VITE_SUPABASE_URL: "https://exlttyafomvqfwgzzjrm.supabase.co",
          }),
        },
      );

      expect(res.status).toBe(500);
      const body = (await res.json()) as Record<string, unknown>;
      expect(body).toEqual({ error: "Could not load live streams." });
      expect(body["diagnostic"]).toBeUndefined();

      expect(errSpy).toHaveBeenCalledWith("[api/live/streams]", {
        operation: "select:live_streams",
        host: "xyytlamiqsyrbvrjsloz.supabase.co",
        code: "42P01",
        message: 'relation "public.live_streams" does not exist',
      });
    } finally {
      errSpy.mockRestore();
    }
  });
});
