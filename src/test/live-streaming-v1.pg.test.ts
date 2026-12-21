// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATION_0056_PATH = path.join(ROOT, "drizzle", "migrations", "0056_ping_live_v1_foundation.sql");
const JOURNAL_PATH = path.join(ROOT, "drizzle", "migrations", "meta", "_journal.json");

const HOST_ID = "40000000-0000-4000-8000-000000000001";
const FOLLOWER_ID = "40000000-0000-4000-8000-000000000002";
const HUB_MEMBER_ID = "40000000-0000-4000-8000-000000000003";
const INVITED_PRIVATE_ID = "40000000-0000-4000-8000-000000000004";
const STRANGER_ID = "40000000-0000-4000-8000-000000000005";
const BLOCKED_ID = "40000000-0000-4000-8000-000000000006";
const HUB_ID = "50000000-0000-4000-8000-000000000001";

const STREAM_PUBLIC = "60000000-0000-4000-8000-000000000001";
const STREAM_FOLLOWERS = "60000000-0000-4000-8000-000000000002";
const STREAM_HUB = "60000000-0000-4000-8000-000000000003";
const STREAM_PRIVATE = "60000000-0000-4000-8000-000000000004";
const STREAM_ABANDONED = "60000000-0000-4000-8000-000000000005";

describe("Ping Live V1 — Migration 0056 PostgreSQL RLS, Viewer Aggregation & Rate Limits", () => {
  let db: PGlite;

  async function asRole<T>(role: "anon" | "authenticated" | "service_role", userId: string | null, fn: () => Promise<T>): Promise<T> {
    await db.exec("BEGIN;");
    try {
      await db.exec(`SET LOCAL ROLE ${role};`);
      await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await db.query("SELECT set_config('request.jwt.claim.role', $1, true)", [role]);
      const res = await fn();
      await db.exec("COMMIT;");
      return res;
    } catch (err) {
      await db.exec("ROLLBACK;").catch(() => {});
      throw err;
    }
  }

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;

      CREATE SCHEMA auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY, email text UNIQUE);
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;

      CREATE TABLE public.hubs (id uuid PRIMARY KEY, name text NOT NULL);
      CREATE TABLE public.hub_members (
        hub_id uuid NOT NULL REFERENCES public.hubs(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        status text NOT NULL DEFAULT 'active',
        PRIMARY KEY (hub_id, user_id)
      );
      CREATE TABLE public.pings (id uuid PRIMARY KEY);
      CREATE TABLE public.follows (
        follower_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        following_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        PRIMARY KEY (follower_id, following_id)
      );
      CREATE TABLE public.blocks (
        blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
        PRIMARY KEY (blocker_id, blocked_id)
      );
    `);

    const sql = fs.readFileSync(MIGRATION_0056_PATH, "utf8");
    await db.exec(sql);

    await db.query(
      `INSERT INTO auth.users (id, email) VALUES
        ($1, 'host@ping.test'),
        ($2, 'follower@ping.test'),
        ($3, 'hub@ping.test'),
        ($4, 'invitee@ping.test'),
        ($5, 'stranger@ping.test'),
        ($6, 'blocked@ping.test')`,
      [HOST_ID, FOLLOWER_ID, HUB_MEMBER_ID, INVITED_PRIVATE_ID, STRANGER_ID, BLOCKED_ID],
    );
    await db.query(`INSERT INTO public.hubs (id, name) VALUES ($1, 'Builders Hub')`, [HUB_ID]);
    await db.query(`INSERT INTO public.hub_members (hub_id, user_id, status) VALUES ($1, $2, 'active')`, [
      HUB_ID,
      HUB_MEMBER_ID,
    ]);
    await db.query(`INSERT INTO public.follows (follower_id, following_id) VALUES ($1, $2)`, [
      FOLLOWER_ID,
      HOST_ID,
    ]);
    await db.query(`INSERT INTO public.blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [
      HOST_ID,
      BLOCKED_ID,
    ]);

    await db.query(
      `INSERT INTO public.live_streams (id, host_id, hub_id, title, visibility, status, room_name, last_host_heartbeat_at) VALUES
        ($1, $5, NULL, 'Public Live', 'public', 'live', 'ping-live-pub', now()),
        ($2, $5, NULL, 'Followers Live', 'followers', 'live', 'ping-live-fol', now()),
        ($3, $5, $6, 'Hub Live', 'hub', 'live', 'ping-live-hub', now()),
        ($4, $5, NULL, 'Private Live', 'private', 'live', 'ping-live-priv', now()),
        ($7, $5, NULL, 'Abandoned Live', 'public', 'live', 'ping-live-old', now() - interval '10 minutes')`,
      [STREAM_PUBLIC, STREAM_FOLLOWERS, STREAM_HUB, STREAM_PRIVATE, HOST_ID, HUB_ID, STREAM_ABANDONED],
    );

    await db.query(
      `INSERT INTO public.live_stream_participants (stream_id, user_id, role, state, can_publish) VALUES
        ($1, $2, 'viewer', 'invited', false)`,
      [STREAM_PRIVATE, INVITED_PRIVATE_ID],
    );
  });

  afterAll(async () => {
    await db.close();
  });

  it("registers 0056_ping_live_v1_foundation sequentially in _journal.json", () => {
    const journal = JSON.parse(fs.readFileSync(JOURNAL_PATH, "utf8"));
    const entry56 = journal.entries.find((e: { idx: number }) => e.idx === 56);
    expect(entry56?.tag).toBe("0056_ping_live_v1_foundation");
  });

  it("blocks direct client writes to privileged streaming tables", async () => {
    await expect(
      asRole("authenticated", STRANGER_ID, async () => {
        await db.query(
          `INSERT INTO public.live_streams (host_id, title, room_name) VALUES ($1, 'Spoof', 'spoof-room')`,
          [STRANGER_ID],
        );
      }),
    ).rejects.toThrow();

    await expect(
      asRole("authenticated", STRANGER_ID, async () => {
        await db.query(
          `UPDATE public.live_streams SET status = 'live' WHERE id = $1`,
          [STREAM_PUBLIC],
        );
      }),
    ).rejects.toThrow();

    await expect(
      asRole("authenticated", STRANGER_ID, async () => {
        await db.query(
          `INSERT INTO public.live_stream_participants (stream_id, user_id, role, state, can_publish)
           VALUES ($1, $2, 'cohost', 'joined', true)`,
          [STREAM_PRIVATE, STRANGER_ID],
        );
      }),
    ).rejects.toThrow();

    await expect(
      asRole("authenticated", STRANGER_ID, async () => {
        await db.query(
          `INSERT INTO public.live_stream_viewer_buckets (stream_id, viewer_id) VALUES ($1, $2)`,
          [STREAM_PUBLIC, STRANGER_ID],
        );
      }),
    ).rejects.toThrow();
  });

  it("enforces visibility, hub membership, private invites, and block restrictions via can_view_live_stream", async () => {
    // Public: visible to stranger, hidden from blocked user
    const strangerIds = await asRole("authenticated", STRANGER_ID, async () =>
      (await db.query<{ id: string }>("SELECT id FROM public.live_streams ORDER BY id")).rows.map((r) => r.id),
    );
    expect(strangerIds).toContain(STREAM_PUBLIC);
    expect(strangerIds).not.toContain(STREAM_FOLLOWERS);
    expect(strangerIds).not.toContain(STREAM_HUB);
    expect(strangerIds).not.toContain(STREAM_PRIVATE);

    const blockedIds = await asRole("authenticated", BLOCKED_ID, async () =>
      (await db.query<{ id: string }>("SELECT id FROM public.live_streams")).rows.map((r) => r.id),
    );
    expect(blockedIds).toHaveLength(0);

    // Followers user sees public + followers
    const followerIds = await asRole("authenticated", FOLLOWER_ID, async () =>
      (await db.query<{ id: string }>("SELECT id FROM public.live_streams")).rows.map((r) => r.id),
    );
    expect(followerIds).toContain(STREAM_FOLLOWERS);
    expect(followerIds).not.toContain(STREAM_HUB);
    expect(followerIds).not.toContain(STREAM_PRIVATE);

    // Hub member sees hub stream
    const hubIds = await asRole("authenticated", HUB_MEMBER_ID, async () =>
      (await db.query<{ id: string }>("SELECT id FROM public.live_streams")).rows.map((r) => r.id),
    );
    expect(hubIds).toContain(STREAM_HUB);
    expect(hubIds).not.toContain(STREAM_PRIVATE);

    // Invited private user sees private stream
    const invitedIds = await asRole("authenticated", INVITED_PRIVATE_ID, async () =>
      (await db.query<{ id: string }>("SELECT id FROM public.live_streams")).rows.map((r) => r.id),
    );
    expect(invitedIds).toContain(STREAM_PRIVATE);
  });

  it("enforces live comment rate limiting (max 5 / 10s), scalable viewer count aggregation, and abandoned stream cleanup", async () => {
    // 5 comments succeed, 6th within 10s is rejected by trigger
    await asRole("authenticated", STRANGER_ID, async () => {
      for (let i = 1; i <= 5; i++) {
        await db.query(
          `INSERT INTO public.live_stream_comments (stream_id, user_id, body) VALUES ($1, $2, $3)`,
          [STREAM_PUBLIC, STRANGER_ID, `Comment ${i}`],
        );
      }
    });
    await expect(
      asRole("authenticated", STRANGER_ID, async () => {
        await db.query(
          `INSERT INTO public.live_stream_comments (stream_id, user_id, body) VALUES ($1, $2, 'Comment 6')`,
          [STREAM_PUBLIC, STRANGER_ID],
        );
      }),
    ).rejects.toThrow(/Too many live comments/i);

    // Viewer heartbeat aggregation
    await asRole("service_role", null, async () => {
      await db.query(
        `INSERT INTO public.live_stream_viewer_buckets (stream_id, viewer_id, bucket_shard, last_heartbeat_at) VALUES
          ($1, $2, 1, now()),
          ($1, $3, 2, now()),
          ($1, $4, 3, now() - interval '2 minutes')`,
        [STREAM_PUBLIC, STRANGER_ID, FOLLOWER_ID, HUB_MEMBER_ID],
      );
      const countRes = await db.query<{ live_stream_refresh_viewer_count: number }>(
        `SELECT public.live_stream_refresh_viewer_count($1, 60)`,
        [STREAM_PUBLIC],
      );
      expect(countRes.rows[0]?.live_stream_refresh_viewer_count).toBe(2);
    });

    // Abandoned stream cleanup terminates STREAM_ABANDONED only
    await asRole("service_role", null, async () => {
      const cleaned = await db.query<{ cleanup_abandoned_live_streams: number }>(
        `SELECT public.cleanup_abandoned_live_streams(180)`,
      );
      expect(cleaned.rows[0]?.cleanup_abandoned_live_streams).toBeGreaterThanOrEqual(1);

      const abandoned = await db.query<{ status: string; ended_reason: string }>(
        `SELECT status, ended_reason FROM public.live_streams WHERE id = $1`,
        [STREAM_ABANDONED],
      );
      expect(abandoned.rows[0]).toEqual({ status: "ended", ended_reason: "abandoned_timeout" });

      const active = await db.query<{ status: string }>(
        `SELECT status FROM public.live_streams WHERE id = $1`,
        [STREAM_PUBLIC],
      );
      expect(active.rows[0]?.status).toBe("live");
    });
  });
});
