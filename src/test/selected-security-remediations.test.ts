// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATION_PATH = path.join(
  ROOT,
  "drizzle/migrations/0052_selected_security_finding_remediations.sql",
);
const USER_ID = "10000000-0000-4000-8000-000000000101";
const OTHER_USER_ID = "10000000-0000-4000-8000-000000000102";
const SIGNAL_ID = "20000000-0000-4000-8000-000000000101";
const USER_TRACK_ID = "30000000-0000-4000-8000-000000000101";
const CATALOG_TRACK_ID = "30000000-0000-4000-8000-000000000102";

describe("Selected security remediations", () => {
  let db: PGlite;

  async function setUser(userId: string, tier = "standard"): Promise<void> {
    await db.query(
      `SELECT
         set_config('request.jwt.claim.sub', $1, true),
         set_config('request.jwt.claim.role', 'authenticated', true),
         set_config('app.test_tier', $2, true),
         set_config('app.test_pro', 'off', true),
         set_config('app.test_admin', 'off', true),
         set_config('app.test_spotlight_editor', 'off', true)`,
      [userId, tier],
    );
  }

  async function asUser<T>(
    userId: string,
    tier: string,
    callback: () => Promise<T>,
  ): Promise<T> {
    await db.exec("BEGIN");
    try {
      await setUser(userId, tier);
      const result = await callback();
      await db.exec("ROLLBACK");
      return result;
    } catch (error) {
      await db.exec("ROLLBACK").catch(() => undefined);
      throw error;
    }
  }

  async function expectRejected(
    userId: string,
    query: string,
    params: unknown[] = [],
    tier = "standard",
  ): Promise<void> {
    await db.exec("BEGIN");
    let caught: unknown;
    try {
      await setUser(userId, tier);
      await db.query(query, params);
    } catch (error) {
      caught = error;
    } finally {
      await db.exec("ROLLBACK").catch(() => undefined);
    }
    expect(caught).toBeInstanceOf(Error);
  }

  async function expectRejectedAfterSetup(
    userId: string,
    setupQuery: string,
    setupParams: unknown[],
    attackQuery: string,
    attackParams: unknown[],
  ): Promise<void> {
    await db.exec("BEGIN");
    let caught: unknown;
    try {
      await setUser(userId);
      await db.query(setupQuery, setupParams);
      await db.exec("SAVEPOINT selected_security_attack");
      try {
        await db.query(attackQuery, attackParams);
      } catch (error) {
        caught = error;
        await db.exec("ROLLBACK TO SAVEPOINT selected_security_attack");
      }
    } finally {
      await db.exec("ROLLBACK").catch(() => undefined);
    }
    expect(caught).toBeInstanceOf(Error);
  }

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN BYPASSRLS;
      CREATE SCHEMA auth;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;

      CREATE TABLE public.user_roles (user_id uuid NOT NULL, role text NOT NULL);
      CREATE TABLE public.feature_entitlement_grants (
        user_id uuid NOT NULL,
        feature_key text NOT NULL,
        effect text NOT NULL,
        revoked_at timestamptz,
        expires_at timestamptz
      );
      CREATE TABLE public.economic_events (
        actor_user_id uuid,
        subject_user_id uuid,
        event_type text,
        created_at timestamptz DEFAULT now(),
        target_id text
      );
      CREATE TABLE public.conversation_members (conversation_id uuid, user_id uuid);
      CREATE TABLE public.dot_transactions (
        user_id uuid,
        amount integer,
        tx_type text,
        created_at timestamptz DEFAULT now()
      );
      CREATE TABLE public.verified_economic_outcomes (
        beneficiary_user_id uuid,
        settlement_status text,
        created_at timestamptz DEFAULT now(),
        net_amount_minor bigint DEFAULT 0
      );
      CREATE TABLE public.hubs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name text,
        slug text UNIQUE,
        tagline text,
        description text,
        rules text,
        category text,
        access text,
        resources jsonb,
        owner_id uuid,
        member_count integer DEFAULT 0
      );
      CREATE TABLE public.hub_members (
        hub_id uuid,
        user_id uuid,
        role text,
        status text,
        PRIMARY KEY (hub_id, user_id)
      );
      CREATE TABLE public.hub_forums (
        hub_id uuid,
        slug text,
        name text,
        description text,
        forum_type text,
        access_level text,
        allow_member_posts boolean,
        created_by uuid,
        UNIQUE (hub_id, slug)
      );
      CREATE TABLE public.signal_publishers (
        signal_id uuid NOT NULL,
        user_id uuid NOT NULL,
        role text NOT NULL,
        assigned_by uuid,
        PRIMARY KEY (signal_id, user_id)
      );
      CREATE TABLE public.spotlight_candidates (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        founder_id uuid NOT NULL,
        pro_verified_at timestamptz
      );
      CREATE TABLE public.ping_clips (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        creator_id uuid NOT NULL,
        video_url text NOT NULL,
        hidden_at timestamptz,
        views_count integer NOT NULL DEFAULT 0,
        likes_count integer NOT NULL DEFAULT 0,
        replies_count integer NOT NULL DEFAULT 0,
        shares_count integer NOT NULL DEFAULT 0,
        saves_count integer NOT NULL DEFAULT 0,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.pings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL,
        media_urls text[] DEFAULT '{}'::text[]
      );
      CREATE TABLE public.music_tracks (
        id uuid PRIMARY KEY,
        title text NOT NULL,
        artist text NOT NULL,
        duration_sec integer NOT NULL,
        preview_url text,
        license_status text NOT NULL,
        provider text NOT NULL DEFAULT 'user_original',
        provider_track_id text,
        available_regions text[] NOT NULL DEFAULT ARRAY['GLOBAL']::text[],
        uploader_id uuid,
        ownership_declared boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE public.content_music_attachments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        target_type text NOT NULL,
        target_id uuid NOT NULL,
        track_id text NOT NULL,
        track_title text NOT NULL,
        track_artist text NOT NULL,
        preview_url text,
        clip_start_sec integer NOT NULL DEFAULT 0,
        clip_duration_sec integer NOT NULL DEFAULT 30,
        attribution_text text NOT NULL DEFAULT '',
        license_status text NOT NULL DEFAULT 'original_user',
        available_regions text[] NOT NULL DEFAULT ARRAY['GLOBAL']::text[],
        created_by uuid NOT NULL
      );
      CREATE TABLE public.business_profiles (
        owner_id uuid NOT NULL,
        verified_status text NOT NULL DEFAULT 'unverified'
      );

      CREATE FUNCTION public.resolve_canonical_membership_tier(p_user_id uuid)
      RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT coalesce(nullif(current_setting('app.test_tier', true), ''), 'standard')
      $$;
      CREATE FUNCTION public.check_feature_entitlement(
        p_user_id uuid, p_feature_key text, p_min_tier text,
        p_log_denial boolean, p_surface text
      ) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT jsonb_build_object('allowed', CASE
          WHEN p_min_tier = 'builder_pro'
            THEN coalesce(current_setting('app.test_tier', true), 'standard') = 'builder_pro'
          ELSE coalesce(current_setting('app.test_tier', true), 'standard') IN ('builder_plus', 'builder_pro')
        END)
      $$;
      CREATE FUNCTION public.has_active_pro_membership(p_user_id uuid)
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT coalesce(current_setting('app.test_pro', true), 'off') = 'on'
      $$;
      CREATE FUNCTION public.is_ping_admin()
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT coalesce(current_setting('app.test_admin', true), 'off') = 'on'
      $$;
      CREATE FUNCTION public.is_spotlight_editor()
      RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT coalesce(current_setting('app.test_spotlight_editor', true), 'off') = 'on'
      $$;
      CREATE FUNCTION public.signal_role(p_signal uuid, p_user uuid)
      RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT role FROM public.signal_publishers WHERE signal_id = p_signal AND user_id = p_user
      $$;
      CREATE FUNCTION public.ensure_my_profile()
      RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
      BEGIN RETURN; END;
      $$;
    `);

    const businessMigration = fs.readFileSync(
      path.join(ROOT, "drizzle/migrations/0050_launch_readiness_security_and_entitlement_unification.sql"),
      "utf8",
    );
    const businessGuardStart = businessMigration.indexOf(
      "CREATE OR REPLACE FUNCTION public.guard_business_profiles_privileged_fields()",
    );
    const businessGuardEnd = businessMigration.indexOf("\n$$;", businessGuardStart);
    if (businessGuardStart < 0 || businessGuardEnd < 0) {
      throw new Error("Could not load the existing business verification guard.");
    }
    await db.exec(businessMigration.slice(businessGuardStart, businessGuardEnd + 4));
    await db.exec(fs.readFileSync(MIGRATION_PATH, "utf8"));
  }, 30_000);

  afterAll(async () => {
    await db.close();
  });

  it("limits requested creator analytics to the plan's 7, 30, or 90 days", async () => {
    await asUser(USER_ID, "standard", async () => {
      const days = async (tier: string) => {
        await db.query("SELECT set_config('app.test_tier', $1, true)", [tier]);
        const result = await db.query<{ days: number }>(
          "SELECT (public.get_creator_economic_summary(90) ->> 'days')::integer AS days",
        );
        return result.rows[0]?.days;
      };

      expect(await days("standard")).toBe(7);
      expect(await days("builder_plus")).toBe(30);
      expect(await days("builder_pro")).toBe(90);
    });
  });

  it("requires Builder Plus or Pro for direct Hub creation", async () => {
    await expectRejected(USER_ID, "SELECT public.create_hub('Test Hub', 'test-hub')");

    await asUser(USER_ID, "builder_plus", async () => {
      const result = await db.query<{ hub: { id: string; member_count: number } }>(
        "SELECT public.create_hub('Test Hub', 'test-hub') AS hub",
      );
      expect(result.rows[0]?.hub.member_count).toBe(1);
      const forums = await db.query<{ count: number }>(
        "SELECT count(*)::integer AS count FROM public.hub_forums",
      );
      expect(forums.rows[0]?.count).toBe(3);
    });
  });

  it("denies Signal publisher additions when the caller has no admin role", async () => {
    await expectRejected(
      USER_ID,
      "SELECT public.add_signal_publisher($1, $2, 'admin')",
      [SIGNAL_ID, OTHER_USER_ID],
    );

    await asUser(USER_ID, "standard", async () => {
      await db.query(
        "INSERT INTO public.signal_publishers (signal_id, user_id, role) VALUES ($1, $2, 'admin')",
        [SIGNAL_ID, USER_ID],
      );
      await db.query("SELECT public.add_signal_publisher($1, $2, 'publisher')", [
        SIGNAL_ID,
        OTHER_USER_ID,
      ]);
      const result = await db.query<{ count: number }>(
        "SELECT count(*)::integer AS count FROM public.signal_publishers WHERE signal_id = $1",
        [SIGNAL_ID],
      );
      expect(result.rows[0]?.count).toBe(2);
    });
  });

  it("derives Pro verification from membership and blocks applicant edits", async () => {
    await asUser(USER_ID, "standard", async () => {
      const created = await db.query<{ pro_verified_at: string | null }>(
        "INSERT INTO public.spotlight_candidates (founder_id, pro_verified_at) VALUES ($1, now()) RETURNING pro_verified_at",
        [USER_ID],
      );
      expect(created.rows[0]?.pro_verified_at).toBeNull();
    });
    await expectRejectedAfterSetup(
      USER_ID,
      "INSERT INTO public.spotlight_candidates (id, founder_id, pro_verified_at) VALUES ('40000000-0000-4000-8000-000000000101', $1, now())",
      [USER_ID],
      "UPDATE public.spotlight_candidates SET pro_verified_at = now() WHERE id = '40000000-0000-4000-8000-000000000101'",
      [],
    );

    await asUser(USER_ID, "standard", async () => {
      await db.query("SELECT set_config('app.test_pro', 'on', true)");
      const verified = await db.query<{ pro_verified_at: string | null }>(
        "INSERT INTO public.spotlight_candidates (founder_id, pro_verified_at) VALUES ($1, NULL) RETURNING pro_verified_at",
        [OTHER_USER_ID],
      );
      expect(verified.rows[0]?.pro_verified_at).not.toBeNull();
    });
  });

  it("zeros forged clip counters and preserves trusted view/share increments", async () => {
    await asUser(USER_ID, "standard", async () => {
      const inserted = await db.query<{ id: string; views_count: number }>(
        `INSERT INTO public.ping_clips (creator_id, video_url, views_count, likes_count, replies_count, shares_count, saves_count)
         VALUES ($1, 'https://media.example/clip.mp4', 999, 99, 88, 77, 66)
         RETURNING id, views_count`,
        [USER_ID],
      );
      const clipId = inserted.rows[0]?.id;
      expect(inserted.rows[0]?.views_count).toBe(0);
      if (!clipId) return;

      await db.query(
        "UPDATE public.ping_clips SET views_count = 999, shares_count = 888 WHERE id = $1",
        [clipId],
      );
      const recordedView = await db.query<{ views_count: number }>(
        "SELECT public.record_clip_view($1) AS views_count",
        [clipId],
      );
      await db.query("SELECT public.record_clip_share($1)", [clipId]);
      const counters = await db.query<{ views_count: number; shares_count: number }>(
        "SELECT views_count, shares_count FROM public.ping_clips WHERE id = $1",
        [clipId],
      );
      expect(recordedView.rows[0]?.views_count).toBe(1);
      expect(counters.rows[0]?.views_count).toBe(1);
      expect(counters.rows[0]?.shares_count).toBe(1);
    });
  });

  it("enforces the existing one, six, and ten-image Ping limits", async () => {
    await expectRejected(
      USER_ID,
      "INSERT INTO public.pings (user_id, media_urls) VALUES ($1, array_fill('image'::text, ARRAY[2]))",
      [USER_ID],
    );
    await expectRejected(
      USER_ID,
      "INSERT INTO public.pings (user_id, media_urls) VALUES ($1, array_fill('image'::text, ARRAY[7]))",
      [USER_ID],
      "builder_plus",
    );
    await expectRejected(
      USER_ID,
      "INSERT INTO public.pings (user_id, media_urls) VALUES ($1, array_fill('image'::text, ARRAY[11]))",
      [USER_ID],
      "builder_pro",
    );

    await asUser(USER_ID, "builder_plus", async () => {
      const result = await db.query<{ count: number }>(
        "INSERT INTO public.pings (user_id, media_urls) VALUES ($1, array_fill('image'::text, ARRAY[6])) RETURNING cardinality(media_urls)::integer AS count",
        [USER_ID],
      );
      expect(result.rows[0]?.count).toBe(6);
    });
    await asUser(USER_ID, "builder_pro", async () => {
      const result = await db.query<{ count: number }>(
        "INSERT INTO public.pings (user_id, media_urls) VALUES ($1, array_fill('image'::text, ARRAY[10])) RETURNING cardinality(media_urls)::integer AS count",
        [USER_ID],
      );
      expect(result.rows[0]?.count).toBe(10);
    });
  });

  it("uses stored track rights and metadata instead of caller-claimed music clearance", async () => {
    await db.query(
      `INSERT INTO public.music_tracks (id, title, artist, duration_sec, preview_url, license_status, provider, uploader_id, ownership_declared)
       VALUES
        ($1, 'Owner Track', 'Owner Artist', 60, 'https://audio.example/original.mp3', 'original_user', 'user_original', $3, true),
        ($2, 'Approved Track', 'Licensed Artist', 90, 'https://audio.example/approved.mp3', 'licensed_catalog', 'trusted_provider', NULL, false)`,
      [USER_TRACK_ID, CATALOG_TRACK_ID, USER_ID],
    );

    await expectRejected(
      USER_ID,
      `INSERT INTO public.content_music_attachments
       (target_type, target_id, track_id, track_title, track_artist, preview_url, license_status, created_by)
       VALUES ('ping', gen_random_uuid(), '30000000-0000-4000-8000-000000000199', 'Fake', 'Fake', 'https://audio.example/fake.mp3', 'licensed_catalog', $1)`,
      [USER_ID],
    );

    await asUser(USER_ID, "standard", async () => {
      const original = await db.query<{
        license_status: string;
        track_title: string;
        preview_url: string | null;
      }>(
        `INSERT INTO public.content_music_attachments
         (target_type, target_id, track_id, track_title, track_artist, preview_url, license_status, created_by)
         VALUES ('ping', gen_random_uuid(), $1, 'Caller Title', 'Caller Artist', 'https://audio.example/fake.mp3', 'licensed_catalog', $2)
         RETURNING license_status, track_title, preview_url`,
        [USER_TRACK_ID, USER_ID],
      );
      expect(original.rows[0]?.license_status).toBe("original_user");
      expect(original.rows[0]?.track_title).toBe("Owner Track");
      expect(original.rows[0]?.preview_url).toBe("https://audio.example/original.mp3");

      const catalog = await db.query<{ license_status: string; track_title: string }>(
        `INSERT INTO public.content_music_attachments
         (target_type, target_id, track_id, track_title, track_artist, license_status, created_by)
         VALUES ('ping', gen_random_uuid(), $1, 'Caller Title', 'Caller Artist', 'licensed_catalog', $2)
         RETURNING license_status, track_title`,
        [CATALOG_TRACK_ID, USER_ID],
      );
      expect(catalog.rows[0]?.license_status).toBe("licensed_catalog");
      expect(catalog.rows[0]?.track_title).toBe("Approved Track");
    });
  });

  it("prevents business owners from setting their own verified badge", async () => {
    await expectRejectedAfterSetup(
      USER_ID,
      "INSERT INTO public.business_profiles (owner_id, verified_status) VALUES ($1, 'unverified')",
      [USER_ID],
      "UPDATE public.business_profiles SET verified_status = 'verified' WHERE owner_id = $1",
      [USER_ID],
    );
  });
});