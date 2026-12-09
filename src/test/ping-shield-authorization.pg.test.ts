// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { citext } from "@electric-sql/pglite/contrib/citext";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(ROOT, "drizzle", "migrations");
const JOURNAL_PATH = path.join(MIGRATIONS_DIR, "meta", "_journal.json");

const ALICE_ID = "20000000-0000-4000-8000-000000000001";
const BOB_ID = "20000000-0000-4000-8000-000000000002";
const CAROL_ID = "20000000-0000-4000-8000-000000000003";
const DAVE_ID = "20000000-0000-4000-8000-000000000004";

describe("Ping Shield Authorization Hardening (0051) — Multi-Account Real PostgreSQL 17", () => {
  let db: PGlite;

  async function asUser<T>(userId: string | null, fn: () => Promise<T>): Promise<T> {
    await db.exec("BEGIN;");
    try {
      if (userId === "service_role") {
        await db.exec(`
          SET LOCAL ROLE service_role;
          SELECT set_config('request.jwt.claim.sub', '', true);
          SELECT set_config('request.jwt.claim.role', 'service_role', true);
        `);
      } else if (userId === null) {
        await db.exec(`
          SET LOCAL ROLE anon;
          SELECT set_config('request.jwt.claim.sub', '', true);
          SELECT set_config('request.jwt.claim.role', 'anon', true);
        `);
      } else {
        await db.exec(`SET LOCAL ROLE authenticated;`);
        await db.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [userId]);
        await db.query(`SELECT set_config('request.jwt.claim.role', 'authenticated', true)`);
      }
      const res = await fn();
      await db.exec("COMMIT;");
      return res;
    } catch (err) {
      await db.exec("ROLLBACK;").catch(() => {});
      throw err;
    }
  }

  async function expectPgReject(
    userId: string | null,
    sqlText: string,
    params: unknown[] = [],
  ): Promise<Error> {
    let caught: unknown = null;
    try {
      await asUser(userId, async () => {
        await db.query(sqlText, params);
      });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    return caught as Error;
  }

  beforeAll(async () => {
    db = await PGlite.create({
      extensions: { pgcrypto, pg_trgm, citext },
    });

    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE ROLE supabase_admin NOLOGIN SUPERUSER;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      CREATE EXTENSION IF NOT EXISTS pgcrypto;
      CREATE EXTENSION IF NOT EXISTS pg_trgm;
      CREATE EXTENSION IF NOT EXISTS citext;

      CREATE SCHEMA auth;
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY,
        email text UNIQUE,
        raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      CREATE FUNCTION auth.role() RETURNS text
      LANGUAGE sql STABLE AS $$
        SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user::text)
      $$;
      GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
      GRANT SELECT ON auth.users TO service_role;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
      GRANT EXECUTE ON FUNCTION auth.role() TO anon, authenticated, service_role;

      CREATE SCHEMA storage;
      CREATE TABLE storage.buckets (
        id text PRIMARY KEY,
        name text NOT NULL,
        public boolean NOT NULL DEFAULT false,
        file_size_limit bigint,
        allowed_mime_types text[],
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE storage.objects (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        bucket_id text NOT NULL REFERENCES storage.buckets(id),
        name text NOT NULL,
        owner uuid,
        metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT storage_objects_bucket_name_unique UNIQUE (bucket_id, name)
      );
      ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
      CREATE FUNCTION storage.foldername(p_name text) RETURNS text[]
      LANGUAGE sql IMMUTABLE AS $$
        SELECT CASE
          WHEN array_length(string_to_array(p_name, '/'), 1) > 1
            THEN (string_to_array(p_name, '/'))[1:array_length(string_to_array(p_name, '/'), 1) - 1]
          ELSE ARRAY[]::text[]
        END
      $$;
      GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
      GRANT SELECT ON storage.buckets TO anon, authenticated;
      GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
      GRANT SELECT ON storage.objects TO anon;
      GRANT ALL ON storage.buckets, storage.objects TO service_role;
      GRANT EXECUTE ON FUNCTION storage.foldername(text) TO anon, authenticated, service_role;

      CREATE PUBLICATION supabase_realtime;
    `);

    const journal = JSON.parse(fs.readFileSync(JOURNAL_PATH, "utf8")) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    for (const entry of journal.entries) {
      const sqlText = fs.readFileSync(path.join(MIGRATIONS_DIR, `${entry.tag}.sql`), "utf8");
      await db.exec(sqlText);
    }

    // Re-run 0051 to prove forward-only idempotency
    await db.exec(
      fs.readFileSync(
        path.join(MIGRATIONS_DIR, "0051_ping_shield_moments_and_signals_hardening.sql"),
        "utf8",
      ),
    );

    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES
        ('${ALICE_ID}', 'alice@shield.test'),
        ('${BOB_ID}', 'bob@shield.test'),
        ('${CAROL_ID}', 'carol@shield.test'),
        ('${DAVE_ID}', 'dave@shield.test');
      INSERT INTO public.profiles (id, username, display_name, bio, profile_visibility) VALUES
        ('${ALICE_ID}', 'shield_alice', 'Alice', 'Creator', 'public'),
        ('${BOB_ID}', 'shield_bob', 'Bob', 'Follower & Publisher', 'public'),
        ('${CAROL_ID}', 'shield_carol', 'Carol', 'Outsider', 'public'),
        ('${DAVE_ID}', 'shield_dave', 'Dave', 'Private Author', 'private')
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        profile_visibility = EXCLUDED.profile_visibility;
    `);
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  it("1. Signal publisher revocation blocks revoked publishers from updating or deleting prior posts, and locks down direct signal_reads writes", async () => {
    const sigRes = await asUser(ALICE_ID, () =>
      db.query<{ sig: { id: string } }>(
        `SELECT public.create_signal('Shield Bulletin', 'shield-bulletin', 'Official updates', 'Security bulletins', 'university', 'https://shield.test') AS sig`,
      ),
    );
    const sigId = sigRes.rows[0]!.sig.id;

    // Alice appoints Bob as publisher
    await asUser(ALICE_ID, () =>
      db.query(`SELECT public.manage_signal_publisher($1, 'shield_bob', 'add', 'publisher')`, [
        sigId,
      ]),
    );

    // Bob publishes a broadcast while authorized
    const postRes = await asUser(BOB_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.signal_posts (signal_id, author_id, title, content, category)
         VALUES ($1, $2, 'Official Notice', 'Original text', 'announcement')
         RETURNING id`,
        [sigId, BOB_ID],
      ),
    );
    const postId = postRes.rows[0]!.id;

    // Active publisher Bob CAN update own post
    const activeUpdate = await asUser(BOB_ID, () =>
      db.query<{ title: string }>(
        `UPDATE public.signal_posts SET title = 'Updated While Active' WHERE id = $1 RETURNING title`,
        [postId],
      ),
    );
    expect(activeUpdate.rows[0]?.title).toBe("Updated While Active");

    // Alice revokes Bob's publisher access
    await asUser(ALICE_ID, () =>
      db.query(`SELECT public.manage_signal_publisher($1, 'shield_bob', 'remove', 'publisher')`, [
        sigId,
      ]),
    );

    // Revoked publisher Bob CANNOT update or delete his previously authored broadcast
    const revokedUpdate = await asUser(BOB_ID, () =>
      db.query<{ id: string }>(
        `UPDATE public.signal_posts SET title = 'Defaced After Revocation' WHERE id = $1 RETURNING id`,
        [postId],
      ),
    );
    expect(revokedUpdate.rows).toHaveLength(0);

    const revokedDelete = await asUser(BOB_ID, () =>
      db.query<{ id: string }>(
        `DELETE FROM public.signal_posts WHERE id = $1 RETURNING id`,
        [postId],
      ),
    );
    expect(revokedDelete.rows).toHaveLength(0);

    // Verify original post content remained untouched
    const verifyPost = await db.query<{ title: string }>(
      `SELECT title FROM public.signal_posts WHERE id = $1`,
      [postId],
    );
    expect(verifyPost.rows[0]?.title).toBe("Updated While Active");

    // Direct client INSERT into public.signal_reads MUST be rejected
    await expectPgReject(
      CAROL_ID,
      `INSERT INTO public.signal_reads (post_id, signal_id, user_id) VALUES ($1, $2, $3)`,
      [postId, sigId, CAROL_ID],
    );

    // Validating RPC mark_signal_read succeeds for authenticated users
    await asUser(CAROL_ID, () =>
      db.query(`SELECT public.mark_signal_read($1)`, [postId]),
    );

    const readRows = await asUser(CAROL_ID, () =>
      db.query<{ post_id: string }>(`SELECT post_id FROM public.signal_reads WHERE post_id = $1`, [postId]),
    );
    expect(readRows.rows).toHaveLength(1);

    // Signal admin/creator Alice CAN still update and delete the post
    const adminUpdate = await asUser(ALICE_ID, () =>
      db.query<{ title: string }>(
        `UPDATE public.signal_posts SET title = 'Admin Correction' WHERE id = $1 RETURNING title`,
        [postId],
      ),
    );
    expect(adminUpdate.rows[0]?.title).toBe("Admin Correction");
  });

  it("2. Moments RPCs (view_moment, toggle_like_moment, reping_moment), direct table INSERTs, and cross-user probing are strictly enforced", async () => {
    // Bob follows Alice; Carol does NOT follow Alice
    await asUser(BOB_ID, () =>
      db.query(`INSERT INTO public.follows (follower_id, following_id) VALUES ($1, $2)`, [
        BOB_ID,
        ALICE_ID,
      ]),
    );

    // Alice creates a followers-only Moment, a close-circle Moment, and a no-comments Moment
    const followersMomentRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moments (author_id, media_url, media_type, caption, audience, allow_comments, allow_repings)
         VALUES ($1, 'https://cdn.ping.test/m1.jpg', 'image', 'Followers only update', 'followers', true, true)
         RETURNING id`,
        [ALICE_ID],
      ),
    );
    const followersMomentId = followersMomentRes.rows[0]!.id;

    const ccMomentRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moments (author_id, media_url, media_type, caption, audience, allow_comments, allow_repings)
         VALUES ($1, 'https://cdn.ping.test/m2.jpg', 'image', 'Close circle secret', 'close_circle', true, true)
         RETURNING id`,
        [ALICE_ID],
      ),
    );
    const ccMomentId = ccMomentRes.rows[0]!.id;

    const noCommentsMomentRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moments (author_id, media_url, media_type, caption, audience, allow_comments, allow_repings)
         VALUES ($1, 'https://cdn.ping.test/m3.jpg', 'image', 'Comments disabled', 'public', false, false)
         RETURNING id`,
        [ALICE_ID],
      ),
    );
    const noCommentsMomentId = noCommentsMomentRes.rows[0]!.id;

    // Cross-user probing via can_view_moment(moment_id, BOB_ID) as Carol MUST return false
    const probeRes = await asUser(CAROL_ID, () =>
      db.query<{ allowed: boolean }>(
        `SELECT public.can_view_moment($1, $2) AS allowed`,
        [followersMomentId, BOB_ID],
      ),
    );
    expect(probeRes.rows[0]?.allowed).toBe(false);

    // Anon cannot call view_moment, toggle_like_moment, or reping_moment
    await expectPgReject(null, `SELECT public.view_moment($1)`, [followersMomentId]);
    await expectPgReject(null, `SELECT public.toggle_like_moment($1)`, [followersMomentId]);
    await expectPgReject(null, `SELECT public.reping_moment($1, 'anon', 'public')`, [followersMomentId]);

    // Unauthorized Carol CANNOT view, like, reply to, or reping Alice's followers-only or close-circle Moments
    await expectPgReject(CAROL_ID, `SELECT public.view_moment($1)`, [followersMomentId]);
    await expectPgReject(CAROL_ID, `SELECT public.toggle_like_moment($1)`, [followersMomentId]);
    await expectPgReject(CAROL_ID, `SELECT public.view_moment($1)`, [ccMomentId]);
    await expectPgReject(CAROL_ID, `SELECT public.toggle_like_moment($1)`, [ccMomentId]);

    // Direct INSERT into moment_views is revoked even for authorized Bob
    await expectPgReject(
      BOB_ID,
      `INSERT INTO public.moment_views (moment_id, viewer_id) VALUES ($1, $2)`,
      [followersMomentId, BOB_ID],
    );

    // Direct INSERT into moment_likes is blocked for unauthorized Carol
    await expectPgReject(
      CAROL_ID,
      `INSERT INTO public.moment_likes (moment_id, user_id, reaction) VALUES ($1, $2, '❤️')`,
      [followersMomentId, CAROL_ID],
    );

    // Direct INSERT into moment_replies blocked by RLS for:
    // (a) unauthorized viewer Carol
    const replyErrA = await expectPgReject(
      CAROL_ID,
      `INSERT INTO public.moment_replies (moment_id, sender_id, recipient_id, message) VALUES ($1, $2, $3, 'Sneak reply')`,
      [followersMomentId, CAROL_ID, ALICE_ID],
    );
    expect(replyErrA.message.toLowerCase()).toContain("row-level security");
    // (b) spoofed recipient_id (Bob trying to address Carol instead of Alice)
    const replyErrB = await expectPgReject(
      BOB_ID,
      `INSERT INTO public.moment_replies (moment_id, sender_id, recipient_id, message) VALUES ($1, $2, $3, 'Wrong recipient')`,
      [followersMomentId, BOB_ID, CAROL_ID],
    );
    expect(replyErrB.message.toLowerCase()).toContain("row-level security");
    // (c) Moment with allow_comments = false
    const replyErrC = await expectPgReject(
      BOB_ID,
      `INSERT INTO public.moment_replies (moment_id, sender_id, recipient_id, message) VALUES ($1, $2, $3, 'Blocked comment')`,
      [noCommentsMomentId, BOB_ID, ALICE_ID],
    );
    expect(replyErrC.message.toLowerCase()).toContain("row-level security");

    // Authorized follower Bob CAN view, like, and reply to the followers-only Moment
    await asUser(BOB_ID, () => db.query(`SELECT public.view_moment($1)`, [followersMomentId]));
    const likedRes = await asUser(BOB_ID, () =>
      db.query<{ liked: boolean }>(`SELECT public.toggle_like_moment($1, '🔥') AS liked`, [
        followersMomentId,
      ]),
    );
    expect(likedRes.rows[0]?.liked).toBe(true);

    const replyRes = await asUser(BOB_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moment_replies (moment_id, sender_id, recipient_id, message)
         VALUES ($1, $2, $3, 'Great update!') RETURNING id`,
        [followersMomentId, BOB_ID, ALICE_ID],
      ),
    );
    expect(replyRes.rows[0]?.id).toBeTruthy();

    // Followers-only Moment CANNOT be expanded to public via RPC OR direct table INSERT
    await expectPgReject(
      BOB_ID,
      `SELECT public.reping_moment($1, 'Expanding to public', 'public')`,
      [followersMomentId],
    );
    await expectPgReject(
      BOB_ID,
      `INSERT INTO public.moment_repings (moment_id, user_id, caption, audience) VALUES ($1, $2, 'Bypass RPC', 'public')`,
      [followersMomentId, BOB_ID],
    );

    // Bob CAN re-ping the followers-only Moment within 'followers' audience
    const repingRes = await asUser(BOB_ID, () =>
      db.query<{ id: string }>(
        `SELECT public.reping_moment($1, 'Sharing with followers', 'followers') AS id`,
        [followersMomentId],
      ),
    );
    expect(repingRes.rows[0]?.id).toBeTruthy();

    // Unauthorized Carol cannot read moment_likes or moment_repings of Alice's followers-only Moment
    const carolLikes = await asUser(CAROL_ID, () =>
      db.query(`SELECT id FROM public.moment_likes WHERE moment_id = $1`, [followersMomentId]),
    );
    expect(carolLikes.rows).toHaveLength(0);

    const carolRepings = await asUser(CAROL_ID, () =>
      db.query(`SELECT id FROM public.moment_repings WHERE moment_id = $1`, [followersMomentId]),
    );
    expect(carolRepings.rows).toHaveLength(0);
  });

  it("3. Migration 0050 guarantees (private profiles, blocks, expiry, and highlighted Moments) remain intact under can_view_moment", async () => {
    // Dave has profile_visibility = 'private' and posts a 'public' Moment
    const daveMomentRes = await asUser(DAVE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moments (author_id, media_url, media_type, caption, audience)
         VALUES ($1, 'https://cdn.ping.test/dave.jpg', 'image', 'Private profile moment', 'public')
         RETURNING id`,
        [DAVE_ID],
      ),
    );
    const daveMomentId = daveMomentRes.rows[0]!.id;

    // Non-mutual Carol and anon CANNOT view or interact with Dave's Moment
    const anonSeeDave = await asUser(null, () =>
      db.query(`SELECT id FROM public.moments WHERE id = $1`, [daveMomentId]),
    );
    expect(anonSeeDave.rows).toHaveLength(0);
    await expectPgReject(CAROL_ID, `SELECT public.view_moment($1)`, [daveMomentId]);

    // Expired public Moment from Alice is hidden unless highlighted
    const expiredRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.moments (author_id, media_url, media_type, caption, audience, expires_at)
         VALUES ($1, 'https://cdn.ping.test/exp.jpg', 'image', 'Expired moment', 'public', now() - interval '2 hours')
         RETURNING id`,
        [ALICE_ID],
      ),
    );
    const expiredId = expiredRes.rows[0]!.id;

    await expectPgReject(CAROL_ID, `SELECT public.view_moment($1)`, [expiredId]);

    // Adding the expired Moment to a public highlight makes it viewable again
    const hlRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.highlights (user_id, title, is_private) VALUES ($1, 'Saved', false) RETURNING id`,
        [ALICE_ID],
      ),
    );
    await asUser(ALICE_ID, () =>
      db.query(`INSERT INTO public.highlight_items (highlight_id, moment_id) VALUES ($1, $2)`, [
        hlRes.rows[0]!.id,
        expiredId,
      ]),
    );

    const carolSeeHighlighted = await asUser(CAROL_ID, () =>
      db.query(`SELECT id FROM public.moments WHERE id = $1`, [expiredId]),
    );
    expect(carolSeeHighlighted.rows).toHaveLength(1);

    // Blocking Carol hides even Alice's highlighted public Moment
    await asUser(ALICE_ID, () =>
      db.query(`INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ($1, $2)`, [
        ALICE_ID,
        CAROL_ID,
      ]),
    );
    const carolBlocked = await asUser(CAROL_ID, () =>
      db.query(`SELECT id FROM public.moments WHERE id = $1`, [expiredId]),
    );
    expect(carolBlocked.rows).toHaveLength(0);
    await expectPgReject(CAROL_ID, `SELECT public.view_moment($1)`, [expiredId]);
  });

  it("4. Hub read receipts enforce reciprocal privacy and block direct client spoofing or snooping", async () => {
    // Alice creates a public hub; Bob joins
    const hubRes = await asUser(ALICE_ID, () =>
      db.query<{ hub: { id: string } }>(
        `SELECT public.create_hub('Shield Hub', 'shield-hub', 'Test hub', 'Desc', 'Rules', 'community', 'public', '[]'::jsonb) AS hub`,
      ),
    );
    const hubId = hubRes.rows[0]!.hub.id;

    await asUser(BOB_ID, () => db.query(`SELECT public.join_hub($1, NULL)`, [hubId]));

    // Bob disables his read receipts
    await asUser(BOB_ID, () =>
      db.query(
        `INSERT INTO public.user_privacy_preferences (user_id, read_receipts_enabled)
         VALUES ($1, false)
         ON CONFLICT (user_id) DO UPDATE SET read_receipts_enabled = false`,
        [BOB_ID],
      ),
    );

    // Alice posts a hub message
    const msgRes = await asUser(ALICE_ID, () =>
      db.query<{ id: string }>(
        `INSERT INTO public.hub_messages (hub_id, sender_id, content) VALUES ($1, $2, 'Check receipts') RETURNING id`,
        [hubId, ALICE_ID],
      ),
    );
    const msgId = msgRes.rows[0]!.id;

    // Direct INSERT into ping_read_receipts is rejected
    await expectPgReject(
      BOB_ID,
      `INSERT INTO public.ping_read_receipts (message_id, hub_id, recipient_id, read_at) VALUES ($1, $2, $3, now())`,
      [msgId, hubId, BOB_ID],
    );

    // Bob marks read via RPC — read_at stays NULL because Bob disabled read receipts
    await asUser(BOB_ID, () =>
      db.query(`SELECT public.mark_hub_messages_read($1, ARRAY[$2::uuid])`, [hubId, msgId]),
    );

    // Alice CANNOT snoop on Bob's ping_read_receipts row directly
    const aliceSnoop = await asUser(ALICE_ID, () =>
      db.query(`SELECT recipient_id FROM public.ping_read_receipts WHERE message_id = $1`, [msgId]),
    );
    expect(aliceSnoop.rows).toHaveLength(0);

    // Summary shows read_count = 0 because Bob opted out of read receipts
    const summary = await asUser(ALICE_ID, () =>
      db.query<{ summary: { read_count: number; readers: unknown[] } }>(
        `SELECT public.get_message_read_summary($1) AS summary`,
        [msgId],
      ),
    );
    expect(summary.rows[0]?.summary.read_count).toBe(0);

    // Anon cannot call read-receipt RPCs
    await expectPgReject(null, `SELECT public.get_message_read_summary($1)`, [msgId]);
  });
});
