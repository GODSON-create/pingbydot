// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { citext } from "@electric-sql/pglite/contrib/citext";
import { authDestination } from "@/lib/auth-return";
import { normalizeDeepLinkPath } from "@/lib/native";
import { classifyServerRequest } from "@/lib/server-routing";
import { applySecurityHeaders } from "@/server";
import { handleGriotAssistRequest } from "@/lib/griot-server";
import { isSafeDeletionTarget } from "@/lib/chat-retention-worker";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS_DIR = path.join(ROOT, "drizzle", "migrations");
const JOURNAL_PATH = path.join(MIGRATIONS_DIR, "meta", "_journal.json");

const OWNER_ID = "10000000-0000-4000-8000-000000000011";
const TESTER_ID = "10000000-0000-4000-8000-000000000012";
const ATTACKER_ID = "10000000-0000-4000-8000-000000000013";
const CUSTOMER_ID = "10000000-0000-4000-8000-000000000014";
const LEGACY_ID = "10000000-0000-4000-8000-000000000015";
const PRIVATE_USER_ID = "10000000-0000-4000-8000-000000000016";

describe("Ping Launch Readiness — Stage 0 Security/RLS & Stage 1 Entitlement Unification (Real PostgreSQL 17)", () => {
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

    // Seed real users, then re-run 0048 & 0050 to prove double-run idempotency AND cohort provisioning
    await db.exec(`
      INSERT INTO auth.users (id, email) VALUES
        ('${OWNER_ID}', 'owner@justping.cv'),
        ('${TESTER_ID}', 'tester@justping.cv'),
        ('${ATTACKER_ID}', 'attacker@justping.cv'),
        ('${CUSTOMER_ID}', 'customer@justping.cv'),
        ('${LEGACY_ID}', 'legacy@justping.cv'),
        ('${PRIVATE_USER_ID}', 'private@justping.cv');

      INSERT INTO public.profiles (id, username, display_name, bio, profile_visibility) VALUES
        ('${OWNER_ID}', 'iamdumvictor1', 'Victor Dum', 'Founder', 'public'),
        ('${TESTER_ID}', 'victech17', 'VICTOR DUM', 'Tester', 'public'),
        ('${ATTACKER_ID}', 'attacker', 'Attacker', 'Bio', 'public'),
        ('${CUSTOMER_ID}', 'customer', 'Customer', 'Bio', 'public'),
        ('${LEGACY_ID}', 'legacyuser', 'Legacy User', 'Bio', 'public'),
        ('${PRIVATE_USER_ID}', 'privateuser', 'Private User', 'Secret', 'private')
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name,
        bio = EXCLUDED.bio,
        profile_visibility = EXCLUDED.profile_visibility;
    `);

    await db.exec(
      fs.readFileSync(
        path.join(MIGRATIONS_DIR, "0048_admin_bootstrap_builder_pro_cohort_and_voice_hardening.sql"),
        "utf8",
      ),
    );
    await db.exec(
      fs.readFileSync(
        path.join(MIGRATIONS_DIR, "0050_launch_readiness_security_and_entitlement_unification.sql"),
        "utf8",
      ),
    );
  }, 120_000);

  afterAll(async () => {
    await db?.close();
  });

  it("0048 provisions Builder Pro cohort, restricts admin strictly to @iamdumvictor1, and hardens voice buckets", async () => {
    const roles = await db.query<{ user_id: string; role: string }>(
      `SELECT user_id, role FROM public.user_roles ORDER BY user_id, role`,
    );
    expect(roles.rows.filter((r) => r.user_id === OWNER_ID).map((r) => r.role)).toEqual([
      "admin",
      "platform_owner",
    ]);
    expect(roles.rows.filter((r) => r.user_id === TESTER_ID)).toEqual([]);

    const buckets = await db.query<{ id: string; public: boolean; allowed_mime_types: string[] }>(
      `SELECT id, public, allowed_mime_types FROM storage.buckets WHERE id IN ('dm-attachments', 'hub-attachments') ORDER BY id`,
    );
    expect(buckets.rows).toHaveLength(2);
    for (const b of buckets.rows) {
      expect(b.public).toBe(false);
      expect(b.allowed_mime_types).toContain("audio/webm");
      expect(b.allowed_mime_types).toContain("audio/mp4");
    }
  });

  it("Stage 1 unifies web, native RPC, service_role, and legacy entitlements without stale fallback leaks", async () => {
    // Seed a legacy-only account_subscriptions Plus user (no subscription_entitlements row)
    await db.exec(`
      INSERT INTO public.account_subscriptions (user_id, tier, status, billing_cycle)
      VALUES ('${LEGACY_ID}', 'plus', 'active', 'dot_credits')
      ON CONFLICT (user_id) DO UPDATE SET tier = 'plus', status = 'active', expires_at = NULL;
    `);

    // 1. Batched public RPC (used on Native Capacitor & web fallback) returns identical canonical tiers
    const batched = await asUser(null, async () => {
      const res = await db.query<{ tiers: Record<string, string> }>(
        `SELECT public.get_public_account_tiers(ARRAY['${OWNER_ID}'::uuid, '${TESTER_ID}'::uuid, '${LEGACY_ID}'::uuid, '${ATTACKER_ID}'::uuid]) AS tiers`,
      );
      return res.rows[0]?.tiers ?? {};
    });
    expect(batched[OWNER_ID]).toBe("builder_pro");
    expect(batched[TESTER_ID]).toBe("builder_pro");
    expect(batched[LEGACY_ID]).toBe("builder_plus");
    expect(batched[ATTACKER_ID]).toBe("standard");

    // 2. C-7: service_role can call check_feature_entitlement & get_effective_user_entitlements
    const proCheck = await asUser("service_role", async () => {
      const res = await db.query<{ result: { allowed: boolean; effectiveTier: string } }>(
        `SELECT public.check_feature_entitlement('${TESTER_ID}'::uuid, 'developer.api_access', 'builder_pro', true, 'test') AS result`,
      );
      return res.rows[0]?.result;
    });
    expect(proCheck?.allowed).toBe(true);
    expect(proCheck?.effectiveTier).toBe("builder_pro");

    const freeCheck = await asUser("service_role", async () => {
      const res = await db.query<{ result: { allowed: boolean; effectiveTier: string } }>(
        `SELECT public.check_feature_entitlement('${ATTACKER_ID}'::uuid, 'developer.api_access', 'builder_pro', true, 'test') AS result`,
      );
      return res.rows[0]?.result;
    });
    expect(freeCheck?.allowed).toBe(false);
    expect(freeCheck?.effectiveTier).toBe("standard");

    // 3. Suspending TESTER via admin_set_user_membership immediately drops ALL resolvers to standard (no stale account_subscriptions bypass!)
    await asUser(OWNER_ID, async () => {
      await db.query(
        `SELECT public.admin_set_user_membership($1::uuid, 'pro', 'suspended', NULL, 'Policy suspension test')`,
        [TESTER_ID],
      );
    });
    const suspendedTier = await asUser(null, async () => {
      const res = await db.query<{ t: string }>(
        `SELECT public.get_public_account_tier('${TESTER_ID}'::uuid) AS t`,
      );
      return res.rows[0]?.t;
    });
    expect(suspendedTier).toBe("standard");

    const hasProAfterSuspend = await asUser("service_role", async () => {
      const res = await db.query<{ ok: boolean }>(
        `SELECT public.has_active_pro_membership('${TESTER_ID}'::uuid) AS ok`,
      );
      return res.rows[0]?.ok;
    });
    expect(hasProAfterSuspend).toBe(false);

    // 4. Legacy upgrade_account_with_dots is revoked from authenticated users
    await expectPgReject(ATTACKER_ID, `SELECT public.upgrade_account_with_dots('pro', 'monthly')`);
  });

  it("C-1 blocks DOT top-up direct INSERT, client fiat tampering, currency mismatch, and post-cancel replay", async () => {
    // Direct INSERT revoked
    await expectPgReject(
      ATTACKER_ID,
      `INSERT INTO public.dot_topup_intents (user_id, rail, dot_amount, fiat_currency, fiat_amount_minor, provider_reference, status)
       VALUES ('${ATTACKER_ID}', 'paystack', 50000, 'NGN', 1, 'FAKE_REF_1', 'pending')`,
    );

    // RPC ignores client-supplied p_fiat_amount_minor = 1 and enforces server price (100 DOT * 2500 kobo = 250000)
    const intent = await asUser(ATTACKER_ID, async () => {
      const res = await db.query<{ row: { provider_reference: string; fiat_amount_minor: number; fiat_currency: string } }>(
        `SELECT public.create_dot_topup_intent(100, 'paystack', 'NGN', 1) AS row`,
      );
      return res.rows[0]?.row;
    });
    expect(intent?.fiat_amount_minor).toBe(250000);
    expect(intent?.fiat_currency).toBe("NGN");

    // Currency mismatch rejected (USD cannot settle NGN intent)
    await expectPgReject(
      "service_role",
      `SELECT public.settle_dot_topup_intent($1, 'evt_1', 250000, 'USD')`,
      [intent!.provider_reference],
    );

    // Underpayment rejected
    await expectPgReject(
      "service_role",
      `SELECT public.settle_dot_topup_intent($1, 'evt_1b', 1000, 'NGN')`,
      [intent!.provider_reference],
    );

    // Explicitly cancel the intent, then prove replaying with valid NGN STILL FAILS (closes post-cancel replay!)
    await db.query(
      `UPDATE public.dot_topup_intents SET status = 'cancelled' WHERE provider_reference = $1`,
      [intent!.provider_reference],
    );
    await expectPgReject(
      "service_role",
      `SELECT public.settle_dot_topup_intent($1, 'evt_2', 250000, 'NGN')`,
      [intent!.provider_reference],
    );

    // Fresh intent settles cleanly & idempotently with exact currency + server amount
    const intent2 = await asUser(ATTACKER_ID, async () => {
      const res = await db.query<{ row: { provider_reference: string; fiat_amount_minor: number } }>(
        `SELECT public.create_dot_topup_intent(100, 'paystack', 'NGN', NULL) AS row`,
      );
      return res.rows[0]?.row;
    });
    const settled1 = await asUser("service_role", async () => {
      const res = await db.query<{ s: { status: string } }>(
        `SELECT public.settle_dot_topup_intent($1, 'evt_3', 250000, 'NGN') AS s`,
        [intent2!.provider_reference],
      );
      return res.rows[0]?.s;
    });
    expect(settled1?.status).toBe("settled");
    const settled2 = await asUser("service_role", async () => {
      const res = await db.query<{ s: { status: string } }>(
        `SELECT public.settle_dot_topup_intent($1, 'evt_3', 250000, 'NGN') AS s`,
        [intent2!.provider_reference],
      );
      return res.rows[0]?.s;
    });
    expect(settled2?.status).toBe("already_settled");
  });

  it("C-4, C-5, C-6, H-1, H-2, H-3, H-4, H-5 & H-12 enforce strict RLS and block privilege/enumeration exploits", async () => {
    // C-5: anon and attacker cannot enumerate Close Circle membership
    await db.exec(`
      INSERT INTO public.user_close_circle (user_id, member_id)
      VALUES ('${OWNER_ID}', '${TESTER_ID}')
      ON CONFLICT DO NOTHING;
    `);
    const anonCircle = await asUser(null, async () => {
      const res = await db.query<{ ok: boolean }>(
        `SELECT public.is_in_close_circle('${OWNER_ID}'::uuid, '${TESTER_ID}'::uuid) AS ok`,
      );
      return res.rows[0]?.ok;
    });
    expect(anonCircle).toBe(false);

    const attackerCircle = await asUser(ATTACKER_ID, async () => {
      const res = await db.query<{ ok: boolean }>(
        `SELECT public.is_in_close_circle('${OWNER_ID}'::uuid, '${TESTER_ID}'::uuid) AS ok`,
      );
      return res.rows[0]?.ok;
    });
    expect(attackerCircle).toBe(false);

    // Anon SELECT on public.moments still runs cleanly without 42501
    const anonMoments = await asUser(null, async () => {
      const res = await db.query(`SELECT id FROM public.moments`);
      return res.rows;
    });
    expect(Array.isArray(anonMoments)).toBe(true);

    // C-6 & H-1: non-admin business owner self-verification blocked & internal_notes hidden from customers
    const bizRes = await asUser(TESTER_ID, async () => {
      const res = await db.query<{ id: string }>(
        `INSERT INTO public.business_profiles (owner_id, name, slug, category, verified_status)
         VALUES ('${TESTER_ID}', 'Test Studio', 'test-studio-sec', 'Technology', 'unverified')
         RETURNING id`,
      );
      return res.rows[0]!;
    });

    await expectPgReject(
      TESTER_ID,
      `UPDATE public.business_profiles SET verified_status = 'verified' WHERE id = $1`,
      [bizRes.id],
    );
    await expectPgReject(
      TESTER_ID,
      `UPDATE public.business_profiles SET owner_id = '${ATTACKER_ID}' WHERE id = $1`,
      [bizRes.id],
    );

    await asUser(CUSTOMER_ID, async () => {
      await db.query(
        `INSERT INTO public.business_enquiries (business_id, customer_id, enquiry_type, subject, message, lead_status)
         VALUES ($1, '${CUSTOMER_ID}', 'general', 'Hello', 'Need quote', 'new')`,
        [bizRes.id],
      );
    });
    await db.query(
      `UPDATE public.business_enquiries SET internal_notes = 'CONFIDENTIAL_MARGIN_50%' WHERE business_id = $1`,
      [bizRes.id],
    );

    const directCustomerRead = await asUser(CUSTOMER_ID, async () => {
      const res = await db.query(`SELECT id, internal_notes FROM public.business_enquiries`);
      return res.rows;
    });
    expect(directCustomerRead).toHaveLength(0);

    const safeCustomerRead = await asUser(CUSTOMER_ID, async () => {
      const res = await db.query<Record<string, unknown>>(
        `SELECT * FROM public.get_my_business_enquiries()`,
      );
      return res.rows;
    });
    expect(safeCustomerRead).toHaveLength(1);
    expect("internal_notes" in safeCustomerRead[0]!).toBe(false);

    // H-2: developer_api_keys blocks forbidden scopes, immutable edits, and un-revocation
    const badHash = "a".repeat(64);
    const goodHash = "b".repeat(64);
    await expectPgReject(
      ATTACKER_ID,
      `INSERT INTO public.developer_api_keys (owner_id, name, key_prefix, key_hash, environment, scopes)
       VALUES ('${ATTACKER_ID}', 'Bad Key', 'ping_live_abcdef12', '${badHash}', 'production', ARRAY['admin:*'])`,
    );

    const keyRow = await asUser(ATTACKER_ID, async () => {
      const res = await db.query<{ id: string }>(
        `INSERT INTO public.developer_api_keys (owner_id, name, key_prefix, key_hash, environment, scopes)
         VALUES ('${ATTACKER_ID}', 'Good Key', 'ping_test_abcdef12', '${goodHash}', 'sandbox', ARRAY['pings:read'])
         RETURNING id`,
      );
      return res.rows[0]!;
    });
    await expectPgReject(
      ATTACKER_ID,
      `UPDATE public.developer_api_keys SET scopes = ARRAY['business:inbox:write'] WHERE id = $1`,
      [keyRow.id],
    );
    await asUser(ATTACKER_ID, async () => {
      await db.query(`UPDATE public.developer_api_keys SET revoked_at = now() WHERE id = $1`, [
        keyRow.id,
      ]);
    });
    await expectPgReject(
      ATTACKER_ID,
      `UPDATE public.developer_api_keys SET revoked_at = NULL WHERE id = $1`,
      [keyRow.id],
    );

    // H-5: visibility = 'hub' Ping hidden from non-members
    const hubPing = await db.query<{ id: string }>(
      `INSERT INTO public.pings (user_id, content, category, visibility)
       VALUES ('${OWNER_ID}', 'Members only hub note', 'update', 'hub')
       RETURNING id`,
    );
    const leakedHubPings = await asUser(null, async () => {
      const res = await db.query(`SELECT id FROM public.pings WHERE id = $1`, [hubPing.rows[0]!.id]);
      return res.rows;
    });
    expect(leakedHubPings).toHaveLength(0);

    // H-12: 0-activity public profile visible to anon; private profile hidden from anon
    const visibleProfiles = await asUser(null, async () => {
      const res = await db.query<{ id: string }>(
        `SELECT id FROM public.profiles WHERE id IN ('${CUSTOMER_ID}', '${PRIVATE_USER_ID}')`,
      );
      return res.rows.map((r) => r.id);
    });
    expect(visibleProfiles).toContain(CUSTOMER_ID);
    expect(visibleProfiles).not.toContain(PRIVATE_USER_ID);
  });

  it("C-2 & C-3: Clip deletion enqueues cleanup without 42703 and delete_user_account purges roles, entitlements & clips", async () => {
    // Seed a Clip owned by CUSTOMER_ID
    const clip = await db.query<{ id: string }>(
      `INSERT INTO public.ping_clips (creator_id, video_url, caption, visibility, processing_status)
       VALUES ('${CUSTOMER_ID}', 'https://example.supabase.co/storage/v1/object/public/clips/${CUSTOMER_ID}/clips/demo.mp4', 'Hello clip', 'public', 'ready')
       RETURNING id`,
    );

    // Deleting a Clip succeeds (previously threw PG 42703) and enqueues into media_deletion_queue
    await asUser(CUSTOMER_ID, async () => {
      await db.query(`DELETE FROM public.ping_clips WHERE id = $1`, [clip.rows[0]!.id]);
    });
    const clipQueue = await db.query<{ bucket: string; source_type: string; object_key: string }>(
      `SELECT bucket, source_type, object_key FROM public.media_deletion_queue WHERE source_type = 'clip_deleted'`,
    );
    expect(clipQueue.rows).toHaveLength(1);
    expect(clipQueue.rows[0]?.bucket).toBe("clips");
    expect(clipQueue.rows[0]?.object_key).toBe(`${CUSTOMER_ID}/clips/demo.mp4`);

    // Seed another Clip + entitlement + role for CUSTOMER_ID, then run delete_user_account()
    await db.exec(`
      INSERT INTO public.ping_clips (creator_id, video_url, caption, visibility, processing_status)
      VALUES ('${CUSTOMER_ID}', 'https://example.supabase.co/storage/v1/object/public/clips/${CUSTOMER_ID}/clips/second.mp4', 'Second clip', 'public', 'ready');
      INSERT INTO public.subscription_entitlements (user_id, plan_slug, status)
      VALUES ('${CUSTOMER_ID}', 'plus', 'active')
      ON CONFLICT (user_id) DO NOTHING;
      INSERT INTO public.user_roles (user_id, role)
      VALUES ('${CUSTOMER_ID}', 'admin')
      ON CONFLICT (user_id, role) DO NOTHING;
    `);

    await asUser(CUSTOMER_ID, async () => {
      await db.query(`SELECT public.delete_user_account()`);
    });

    const leftoverProfile = await db.query(`SELECT id FROM public.profiles WHERE id = $1`, [
      CUSTOMER_ID,
    ]);
    const leftoverRoles = await db.query(`SELECT role FROM public.user_roles WHERE user_id = $1`, [
      CUSTOMER_ID,
    ]);
    const leftoverEnt = await db.query(
      `SELECT plan_slug FROM public.subscription_entitlements WHERE user_id = $1`,
      [CUSTOMER_ID],
    );
    expect(leftoverProfile.rows).toHaveLength(0);
    expect(leftoverRoles.rows).toHaveLength(0);
    expect(leftoverEnt.rows).toHaveLength(0);
  });

  it("Server security boundaries enforce headers, manifest routing, safe redirects, GRIOT opt-in & clips cleanup", async () => {
    // H-7: Production security headers
    const secured = applySecurityHeaders(new Response("ok", { status: 200 }));
    expect(secured.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    expect(secured.headers.get("X-Frame-Options")).toBe("DENY");
    expect(secured.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(secured.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");

    // Broken /app/manifest.webmanifest routing
    const manifestDecision = classifyServerRequest("/app/manifest.webmanifest", "", "GET", "/app");
    expect(manifestDecision).toEqual({
      type: "redirect",
      location: "/manifest.webmanifest",
      status: 302,
    });

    // H-8: Open-redirect & deep-link allowlist
    expect(authDestination("/app//evil.com")).toBe("/explore");
    expect(authDestination("/app/inbox?section=chats")).toBe("/inbox?section=chats");
    expect(normalizeDeepLinkPath("https://evil.example/login?code=123")).toBeNull();
    expect(normalizeDeepLinkPath("javascript:alert(1)")).toBeNull();
    expect(normalizeDeepLinkPath("https://www.justping.cv/app/login?code=abc")).toBe(
      "/login?code=abc",
    );
    expect(normalizeDeepLinkPath("pingbydot://login?code=abc")).toBe("/login?code=abc");

    // H-9: GRIOT server enforces opt-in consent
    const deniedGriot = await handleGriotAssistRequest(
      new Request("https://www.justping.cv/app/api/griot/assist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer a.b.c" },
        body: JSON.stringify({ mode: "draft_ping", prompt: "Hello" }),
      }),
      {
        authenticateRequest: async () => ({
          userId: OWNER_ID,
          checkConsent: async () => false,
          checkRateLimit: async () => ({
            allowed: true,
            remaining: 10,
            retryAfterSeconds: 60,
            source: "database",
          }),
        }),
      },
    );
    expect(deniedGriot.status).toBe(403);

    // H-6: Deletion worker accepts clips bucket keys and rejects traversal
    expect(isSafeDeletionTarget("clips", `${OWNER_ID}/clips/video.mp4`)).toBe(true);
    expect(isSafeDeletionTarget("clips", `../etc/passwd`)).toBe(false);
  });
});
