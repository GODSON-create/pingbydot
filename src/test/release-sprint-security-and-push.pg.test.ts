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

describe("Ping Release Sprint — Push Tokens & Critical Security Remediations (Real PostgreSQL 17)", () => {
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

    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES
        ('${ALICE_ID}', 'alice@justping.cv'),
        ('${BOB_ID}', 'bob@justping.cv'),
        ('${CAROL_ID}', 'carol@justping.cv');

      INSERT INTO public.profiles (id, username, display_name, bio, profile_visibility) VALUES
        ('${ALICE_ID}', 'alice_builder', 'Alice Builder', 'Building Ping', 'public'),
        ('${BOB_ID}', 'bob_builder', 'Bob Builder', 'Testing Ping', 'public'),
        ('${CAROL_ID}', 'carol_builder', 'Carol Builder', 'Exploring Ping', 'public')
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        bio = EXCLUDED.bio,
        profile_visibility = EXCLUDED.profile_visibility;
    `);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  it("1. enforces owner-isolated push token registration, revocation, and invalid-token cleanup (0053)", async () => {
    const fcmToken = "fcm_device_token_alice_1234567890abcdef";
    const reg = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{ res: { id: string; user_id: string; is_active: boolean } }>(
        `SELECT public.register_push_token($1, 'android', 'fcm', NULL, NULL, NULL, 'Pixel 9', '1.0.0') AS res`,
        [fcmToken],
      );
      return rows[0]!.res;
    });
    expect(reg.user_id).toBe(ALICE_ID);
    expect(reg.is_active).toBe(true);

    // Bob cannot read Alice's push tokens or delivery logs
    const bobVisible = await asUser(BOB_ID, async () => {
      const { rows } = await db.query(`SELECT id FROM public.user_push_tokens`);
      return rows;
    });
    expect(bobVisible).toHaveLength(0);

    await expectPgReject(BOB_ID, `SELECT id FROM public.push_delivery_logs`);

    // Service role marks invalid_token -> auto-revokes token
    const deliveryRes = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { token_revoked: boolean; log_id: string } }>(
        `SELECT public.record_push_delivery_result(
          'dedupe:invalid:1', $1::uuid, $2::uuid, 'android', 'fcm', 'invalid_token', 1, 'UNREGISTERED', 'Gone', '/inbox', NULL
        ) AS res`,
        [ALICE_ID, reg.id],
      );
      return rows[0]!.res;
    });
    expect(deliveryRes.token_revoked).toBe(true);

    const tokenState = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{ is_active: boolean; revoked_at: string | null }>(
        `SELECT is_active, revoked_at FROM public.user_push_tokens WHERE id = $1`,
        [reg.id],
      );
      return rows[0]!;
    });
    expect(tokenState.is_active).toBe(false);
    expect(tokenState.revoked_at).not.toBeNull();

    // Alice re-registers and revokes explicitly
    await asUser(ALICE_ID, async () => {
      await db.query(
        `SELECT public.register_push_token($1, 'android', 'fcm', NULL, NULL, NULL, 'Pixel 9', '1.0.1')`,
        [fcmToken],
      );
      await db.query(`SELECT public.revoke_push_token($1, NULL)`, [fcmToken]);
      const { rows } = await db.query<{ is_active: boolean }>(
        `SELECT is_active FROM public.user_push_tokens WHERE id = $1`,
        [reg.id],
      );
      expect(rows[0]!.is_active).toBe(false);
    });
  });

  it("2. hides expired Moments from other users via RLS and deletes atomically via delete_moment RPC", async () => {
    const expiredMomentId = "30000000-0000-4000-8000-000000000001";
    const activeMomentId = "30000000-0000-4000-8000-000000000002";

    await db.query(
      `INSERT INTO public.moments (id, author_id, media_url, media_type, caption, audience, expires_at)
       VALUES
         ($1::uuid, $3::uuid, 'storage://private-moments/' || $3::text || '/expired.jpg', 'image', 'Old moment', 'public', now() - interval '2 hours'),
         ($2::uuid, $3::uuid, 'storage://private-moments/' || $3::text || '/active.jpg', 'image', 'Live moment', 'public', now() + interval '20 hours')`,
      [expiredMomentId, activeMomentId, ALICE_ID],
    );

    // Bob sees only the active Moment, never the expired one
    const bobMoments = await asUser(BOB_ID, async () => {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM public.moments WHERE id IN ($1, $2)`,
        [expiredMomentId, activeMomentId],
      );
      return rows.map((r) => r.id);
    });
    expect(bobMoments).toEqual([activeMomentId]);

    // Bob cannot delete Alice's active Moment
    await expectPgReject(BOB_ID, `SELECT public.delete_moment($1::uuid)`, [activeMomentId]);

    // Alice deletes her own Moment -> soft-deleted and hidden from everyone
    const delRes = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{ res: { deleted: boolean } }>(
        `SELECT public.delete_moment($1::uuid) AS res`,
        [activeMomentId],
      );
      return rows[0]!.res;
    });
    expect(delRes.deleted).toBe(true);

    const afterDelete = await asUser(BOB_ID, async () => {
      const { rows } = await db.query(`SELECT id FROM public.moments WHERE id = $1`, [
        activeMomentId,
      ]);
      return rows;
    });
    expect(afterDelete).toHaveLength(0);
  });

  it("3. locks down Learn assessment grading to service_role and credits earned_balance separately", async () => {
    const courseSlug = "release-sprint-verified-course";
    await db.query(
      `INSERT INTO public.learn_courses (
         slug, sort_order, title, subtitle, description, total_lessons, total_exercises, min_assessment_score, is_published
       ) VALUES (
         $1, 99, 'Release Verification Course', 'Subtitle', 'Desc', 1, 1, 70, true
       ) ON CONFLICT (slug) DO NOTHING`,
      [courseSlug],
    );
    await db.query(
      `INSERT INTO public.course_entitlements (user_id, course_slug, access_status, grant_source, approved_grant_dot, released_grant_dot)
       VALUES ($1, $2, 'active', 'admin_grant', 25, 0)
       ON CONFLICT (user_id, course_slug) DO UPDATE SET access_status = 'active', approved_grant_dot = 25, released_grant_dot = 0`,
      [ALICE_ID, courseSlug],
    );
    await db.query(
      `INSERT INTO public.learn_course_progress (user_id, course_slug, completed_lesson_ids, submitted_exercises)
       VALUES ($1, $2, ARRAY['lesson-1']::text[], '{"ex-1":"done"}'::jsonb)
       ON CONFLICT (user_id, course_slug) DO UPDATE SET completed_lesson_ids = EXCLUDED.completed_lesson_ids, submitted_exercises = EXCLUDED.submitted_exercises`,
      [ALICE_ID, courseSlug],
    );

    // Authenticated user CANNOT call legacy submit_learn_assessment or new submit_learn_assessment_for_user
    await expectPgReject(ALICE_ID, `SELECT public.submit_learn_assessment($1, 100)`, [courseSlug]);
    await expectPgReject(
      ALICE_ID,
      `SELECT public.submit_learn_assessment_for_user($1::uuid, $2, 100)`,
      [ALICE_ID, courseSlug],
    );

    // Server (service_role) CAN grade and release educational milestone DOT into earned_balance
    const graded = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        res: { passed: boolean; grant_dot_released: number; progress: { certificate_code: string } };
      }>(`SELECT public.submit_learn_assessment_for_user($1::uuid, $2, 92) AS res`, [
        ALICE_ID,
        courseSlug,
      ]);
      return rows[0]!.res;
    });
    expect(graded.passed).toBe(true);
    expect(graded.grant_dot_released).toBe(25);
    expect(graded.progress.certificate_code).toMatch(/^PING-LEARN-/);

    const wallet = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        balance: number;
        earned_balance: number;
        purchased_balance: number;
      }>(`SELECT balance, earned_balance, purchased_balance FROM public.dot_wallets WHERE user_id = $1`, [
        ALICE_ID,
      ]);
      return rows[0]!;
    });
    expect(wallet.earned_balance).toBe(25);
    expect(wallet.purchased_balance).toBe(0);
    expect(wallet.balance).toBe(25);
  });

  it("4. enforces DOT USD parity floor ($0.03/DOT), purchased/earned bucket separation, and Paystack webhook idempotency", async () => {
    // Client attempts to pass forged 10 cents for 100 DOT in USD -> server enforces 300 cents ($3.00)
    const intent = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{
        res: { provider_reference: string; fiat_amount_minor: number; fiat_currency: string };
      }>(`SELECT public.create_dot_topup_intent(100, 'paystack', 'USD', 10) AS res`);
      return rows[0]!.res;
    });
    expect(intent.fiat_currency).toBe("USD");
    expect(intent.fiat_amount_minor).toBe(300);

    // Settle via service_role -> credits purchased_balance separately from earned_balance (25)
    const settled = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { status: string; credit_bucket: string } }>(
        `SELECT public.settle_dot_topup_intent($1, 'evt_paystack_1', 300, 'USD') AS res`,
        [intent.provider_reference],
      );
      return rows[0]!.res;
    });
    expect(settled.status).toBe("settled");
    expect(settled.credit_bucket).toBe("purchased");

    const walletAfterSettle = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        balance: number;
        purchased_balance: number;
        earned_balance: number;
      }>(
        `SELECT balance, purchased_balance, earned_balance FROM public.dot_wallets WHERE user_id = $1`,
        [ALICE_ID],
      );
      return rows[0]!;
    });
    expect(walletAfterSettle.purchased_balance).toBe(100);
    expect(walletAfterSettle.earned_balance).toBe(25);
    expect(walletAfterSettle.balance).toBe(125);

    // Paystack webhook idempotency ledger rejects duplicate event_key and denies authenticated access
    await asUser("service_role", async () => {
      await db.query(
        `INSERT INTO public.paystack_webhook_events (event_key, event_type, provider_reference, payload_sha256, status)
         VALUES ('charge.success:evt_1', 'charge.success', $1, 'abc123', 'processed')`,
        [intent.provider_reference],
      );
    });
    await expectPgReject(
      "service_role",
      `INSERT INTO public.paystack_webhook_events (event_key, event_type, provider_reference, payload_sha256, status)
       VALUES ('charge.success:evt_1', 'charge.success', $1, 'abc123', 'processed')`,
      [intent.provider_reference],
    );
    await expectPgReject(ALICE_ID, `SELECT * FROM public.paystack_webhook_events`);
  });

  it("5. scrubs deleted private message content/media and refreshes conversation preview atomically", async () => {
    const convId = "40000000-0000-4000-8000-000000000001";
    const msg1Id = "40000000-0000-4000-8000-000000000011";
    const msg2Id = "40000000-0000-4000-8000-000000000012";

    await asUser("service_role", async () => {
      await db.query(
        `INSERT INTO public.conversations (id, type, created_by, last_message_preview, last_message_at)
         VALUES ($1, 'direct', $2, 'Secret latest message', now())`,
        [convId, ALICE_ID],
      );
      await db.query(
        `INSERT INTO public.conversation_members (conversation_id, user_id) VALUES ($1, $2), ($1, $3)`,
        [convId, ALICE_ID, BOB_ID],
      );
      await db.query(
        `INSERT INTO public.private_messages (id, conversation_id, sender_id, content, created_at)
         VALUES
           ($1, $3, $4, 'Earlier visible note', now() - interval '2 minutes'),
           ($2, $3, $4, 'Secret latest message', now() - interval '1 minute')`,
        [msg1Id, msg2Id, convId, ALICE_ID],
      );
      await db.query(
        `UPDATE public.private_messages SET media_url = 'storage://dm-attachments/' || $2 || '/secret.jpg', media_type = 'image' WHERE id = $1`,
        [msg2Id, ALICE_ID],
      );
    });

    // Bob cannot delete Alice's message
    await expectPgReject(BOB_ID, `SELECT public.delete_private_message($1::uuid)`, [msg2Id]);

    // Alice deletes msg2 -> content/media scrubbed and preview falls back to msg1
    await asUser(ALICE_ID, async () => {
      await db.query(`SELECT public.delete_private_message($1::uuid)`, [msg2Id]);
    });

    const check = await asUser("service_role", async () => {
      const msgRow = (
        await db.query<{ content: string; media_url: string | null; deleted_at: string | null }>(
          `SELECT content, media_url, deleted_at FROM public.private_messages WHERE id = $1`,
          [msg2Id],
        )
      ).rows[0]!;
      const convRow = (
        await db.query<{ last_message_preview: string }>(
          `SELECT last_message_preview FROM public.conversations WHERE id = $1`,
          [convId],
        )
      ).rows[0]!;
      return { msgRow, convRow };
    });

    expect(check.msgRow.deleted_at).not.toBeNull();
    expect(check.msgRow.content).toBe("");
    expect(check.msgRow.media_url).toBeNull();
    expect(check.convRow.last_message_preview).toBe("Earlier visible note");
  });

  it("6. enforces private-clips bucket privacy and follower-only storage access authorization", async () => {
    const objectName = `${ALICE_ID}/clip-followers-only.mp4`;
    const clipId = "50000000-0000-4000-8000-000000000001";

    const bucketRow = await asUser("service_role", async () => {
      const { rows } = await db.query<{ id: string; public: boolean }>(
        `SELECT id, public FROM storage.buckets WHERE id = 'private-clips'`,
      );
      return rows[0]!;
    });
    expect(bucketRow.id).toBe("private-clips");
    expect(bucketRow.public).toBe(false);

    await db.query(
      `INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('private-clips', $1, $2)`,
      [objectName, ALICE_ID],
    );
    await db.query(
      `INSERT INTO public.ping_clips (id, creator_id, caption, video_url, duration_sec, visibility)
       VALUES ($1, $2, 'Followers Clip', $3, 18, 'followers')`,
      [clipId, ALICE_ID, `storage://private-clips/${objectName}`],
    );
    // Bob follows Alice; Carol does NOT
    await db.query(
      `INSERT INTO public.follows (follower_id, following_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [BOB_ID, ALICE_ID],
    );

    const aliceCanAccess = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{ ok: boolean }>(
        `SELECT public.can_access_clip_storage_object($1) AS ok`,
        [objectName],
      );
      return rows[0]!.ok;
    });
    const bobCanAccess = await asUser(BOB_ID, async () => {
      const { rows } = await db.query<{ ok: boolean }>(
        `SELECT public.can_access_clip_storage_object($1) AS ok`,
        [objectName],
      );
      return rows[0]!.ok;
    });
    const carolCanAccess = await asUser(CAROL_ID, async () => {
      const { rows } = await db.query<{ ok: boolean }>(
        `SELECT public.can_access_clip_storage_object($1) AS ok`,
        [objectName],
      );
      return rows[0]!.ok;
    });
    const anonCanAccess = await asUser(null, async () => {
      const { rows } = await db.query<{ ok: boolean }>(
        `SELECT public.can_access_clip_storage_object($1) AS ok`,
        [objectName],
      );
      return rows[0]!.ok;
    });

    expect(aliceCanAccess).toBe(true);
    expect(bobCanAccess).toBe(true);
    expect(carolCanAccess).toBe(false);
    expect(anonCanAccess).toBe(false);

    // Deleting the private clip revokes follower storage access immediately
    await db.query(`DELETE FROM public.ping_clips WHERE id = $1::uuid`, [clipId]);
    const bobAfterClipDelete = await asUser(BOB_ID, async () => {
      const { rows } = await db.query<{ ok: boolean }>(
        `SELECT public.can_access_clip_storage_object($1) AS ok`,
        [objectName],
      );
      return rows[0]!.ok;
    });
    expect(bobAfterClipDelete).toBe(false);
  });

  it("7. blocks unauthorized wallet RPCs, rejects amount/currency mismatches, deduplicates settlement, and conserves balances across refunds", async () => {
    const intent = await asUser(BOB_ID, async () => {
      const { rows } = await db.query<{
        res: { provider_reference: string; fiat_amount_minor: number; fiat_currency: string };
      }>(`SELECT public.create_dot_topup_intent(50, 'paystack', 'USD', 150) AS res`);
      return rows[0]!.res;
    });
    expect(intent.fiat_amount_minor).toBe(150);

    // Authenticated user CANNOT settle or reverse top-up intents
    await expectPgReject(
      BOB_ID,
      `SELECT public.settle_dot_topup_intent($1, 'spoof_evt', 150, 'USD')`,
      [intent.provider_reference],
    );
    await expectPgReject(
      BOB_ID,
      `SELECT public.reverse_dot_topup_intent($1, 'spoof_refund')`,
      [intent.provider_reference],
    );

    // Currency and amount mismatches are rejected by settle_dot_topup_intent
    await expectPgReject(
      "service_role",
      `SELECT public.settle_dot_topup_intent($1, 'evt_wrong_ccy', 150, 'NGN')`,
      [intent.provider_reference],
    );
    await expectPgReject(
      "service_role",
      `SELECT public.settle_dot_topup_intent($1, 'evt_wrong_amt', 99, 'USD')`,
      [intent.provider_reference],
    );

    // Exactly-once settlement even if settle_dot_topup_intent is replayed
    await asUser("service_role", async () => {
      await db.query(`SELECT public.settle_dot_topup_intent($1, 'evt_bob_1', 150, 'USD')`, [
        intent.provider_reference,
      ]);
      await db.query(`SELECT public.settle_dot_topup_intent($1, 'evt_bob_1', 150, 'USD')`, [
        intent.provider_reference,
      ]);
    });

    const settledWallet = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        balance: number;
        purchased_balance: number;
        earned_balance: number;
      }>(
        `SELECT balance, purchased_balance, earned_balance FROM public.dot_wallets WHERE user_id = $1`,
        [BOB_ID],
      );
      return rows[0]!;
    });
    expect(settledWallet).toEqual({ balance: 50, purchased_balance: 50, earned_balance: 0 });

    // Refund/reversal deducts purchased_balance and preserves balance = purchased + earned
    await asUser("service_role", async () => {
      await db.query(`SELECT public.reverse_dot_topup_intent($1, 'refund.processed')`, [
        intent.provider_reference,
      ]);
    });

    const reversedWallet = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        balance: number;
        purchased_balance: number;
        earned_balance: number;
      }>(
        `SELECT balance, purchased_balance, earned_balance FROM public.dot_wallets WHERE user_id = $1`,
        [BOB_ID],
      );
      return rows[0]!;
    });
    expect(reversedWallet).toEqual({ balance: 0, purchased_balance: 0, earned_balance: 0 });

    // Global conservation check across all wallets in the database
    const mismatches = await asUser("service_role", async () => {
      const { rows } = await db.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt FROM public.dot_wallets WHERE (purchased_balance + earned_balance) <> balance`,
      );
      return rows[0]!.cnt;
    });
    expect(mismatches).toBe(0);
  });

  it("8. enforces Moments close-circle, mutual blocks, author expired access, media cleanup queue, and drops legacy 0037 bypass policies", async () => {
    // Verify legacy 0037 policies are completely absent from pg_policies
    const legacyPolicies = await asUser("service_role", async () => {
      const { rows } = await db.query<{ policyname: string }>(
        `SELECT policyname FROM pg_policies
         WHERE schemaname = 'public' AND tablename = 'moments'
           AND policyname IN ('Public moments viewable by anyone', 'Restricted moments viewable by authorized users')`,
      );
      return rows;
    });
    expect(legacyPolicies).toHaveLength(0);

    const ccMomentId = "30000000-0000-4000-8000-000000000011";
    const pubMomentId = "30000000-0000-4000-8000-000000000012";
    const expMomentId = "30000000-0000-4000-8000-000000000013";

    await db.query(
      `INSERT INTO public.user_close_circle (user_id, member_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [ALICE_ID, BOB_ID],
    );
    await db.query(
      `INSERT INTO public.moments (id, author_id, media_url, media_type, caption, audience, expires_at)
       VALUES
         ($1::uuid, $4::uuid, 'storage://private-moments/' || $4::text || '/cc-only.jpg', 'image', 'CC only', 'close_circle', now() + interval '12 hours'),
         ($2::uuid, $4::uuid, 'storage://private-moments/' || $4::text || '/pub-block.jpg', 'image', 'Public block test', 'public', now() + interval '12 hours'),
         ($3::uuid, $4::uuid, 'storage://private-moments/' || $4::text || '/exp-author.jpg', 'image', 'Expired author test', 'public', now() - interval '3 hours')`,
      [ccMomentId, pubMomentId, expMomentId, ALICE_ID],
    );

    // Author Alice sees all 3 including her own expired Moment
    const aliceIds = await asUser(ALICE_ID, async () => {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM public.moments WHERE id IN ($1, $2, $3)`,
        [ccMomentId, pubMomentId, expMomentId],
      );
      return rows.map((r) => r.id);
    });
    expect(aliceIds).toHaveLength(3);

    // Bob (Close Circle) sees cc + pub (NOT expired); Carol (non-Close Circle) sees ONLY pub
    const bobIds = await asUser(BOB_ID, async () => {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM public.moments WHERE id IN ($1, $2, $3)`,
        [ccMomentId, pubMomentId, expMomentId],
      );
      return rows.map((r) => r.id);
    });
    expect(bobIds.sort()).toEqual([ccMomentId, pubMomentId].sort());

    const carolIds = await asUser(CAROL_ID, async () => {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM public.moments WHERE id IN ($1, $2, $3)`,
        [ccMomentId, pubMomentId, expMomentId],
      );
      return rows.map((r) => r.id);
    });
    expect(carolIds).toEqual([pubMomentId]);

    // Mutual block hides Alice's Moments from Carol immediately
    await db.query(
      `INSERT INTO public.user_blocks (blocker_id, blocked_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [ALICE_ID, CAROL_ID],
    );
    const carolAfterBlock = await asUser(CAROL_ID, async () => {
      const { rows } = await db.query<{ id: string }>(
        `SELECT id FROM public.moments WHERE id IN ($1, $2, $3)`,
        [ccMomentId, pubMomentId, expMomentId],
      );
      return rows;
    });
    expect(carolAfterBlock).toHaveLength(0);

    // Deleting ccMomentId enqueues its private storage object into media_deletion_queue
    await asUser(ALICE_ID, async () => {
      await db.query(`SELECT public.delete_moment($1::uuid)`, [ccMomentId]);
    });
    const queuedMedia = await asUser("service_role", async () => {
      const { rows } = await db.query<{ bucket: string; object_key: string }>(
        `SELECT bucket, object_key FROM public.media_deletion_queue WHERE object_key = $1`,
        [`${ALICE_ID}/cc-only.jpg`],
      );
      return rows;
    });
    expect(queuedMedia).toHaveLength(1);
    expect(queuedMedia[0]!.bucket).toBe("private-moments");
  });

  it("9. prevents duplicate Learn assessment credit grants on repeated server submissions", async () => {
    const courseSlug = "release-sprint-verified-course";
    const walletBefore = await asUser("service_role", async () => {
      const { rows } = await db.query<{ balance: number; earned_balance: number }>(
        `SELECT balance, earned_balance FROM public.dot_wallets WHERE user_id = $1`,
        [ALICE_ID],
      );
      return rows[0]!;
    });

    // Re-submitting an already-passed course must NOT grant DOT a second time
    const repeatRes = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        res: { passed: boolean; grant_dot_released: number };
      }>(`SELECT public.submit_learn_assessment_for_user($1::uuid, $2, 98) AS res`, [
        ALICE_ID,
        courseSlug,
      ]);
      return rows[0]!.res;
    });
    expect(repeatRes.passed).toBe(true);
    expect(repeatRes.grant_dot_released).toBe(0);

    const walletAfter = await asUser("service_role", async () => {
      const { rows } = await db.query<{ balance: number; earned_balance: number }>(
        `SELECT balance, earned_balance FROM public.dot_wallets WHERE user_id = $1`,
        [ALICE_ID],
      );
      return rows[0]!;
    });
    expect(walletAfter).toEqual(walletBefore);
  });
});
