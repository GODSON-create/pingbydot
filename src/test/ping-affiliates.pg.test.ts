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

const ADMIN_ID = "40000000-0000-4000-8000-000000000001";
const OWNER_ID = "40000000-0000-4000-8000-000000000002";
const CREATOR_ID = "40000000-0000-4000-8000-000000000003";
const BUYER_ID = "40000000-0000-4000-8000-000000000004";
const OTHER_CREATOR_ID = "40000000-0000-4000-8000-000000000005";

describe("Ping Affiliates & 100 African Creator Army — Migration 0055 (Real PostgreSQL 17)", () => {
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
        ('${ADMIN_ID}', 'founder@justping.cv'),
        ('${OWNER_ID}', 'brand@arise.africa'),
        ('${CREATOR_ID}', 'amara@creators.africa'),
        ('${BUYER_ID}', 'buyer@justping.cv'),
        ('${OTHER_CREATOR_ID}', 'kwame@creators.africa');

      INSERT INTO public.profiles (id, username, display_name, bio, profile_visibility) VALUES
        ('${ADMIN_ID}', 'ping_founder', 'Ping Founder', 'Founder', 'public'),
        ('${OWNER_ID}', 'arise_brand', 'Arise Commerce', 'Partner brand', 'public'),
        ('${CREATOR_ID}', 'amara_lagos', 'Amara Okafor', 'Tech creator', 'public'),
        ('${BUYER_ID}', 'buyer_nairobi', 'Kiprono Buyer', 'Ping subscriber', 'public'),
        ('${OTHER_CREATOR_ID}', 'kwame_accra', 'Kwame Mensah', 'Creator', 'public')
      ON CONFLICT (id) DO UPDATE SET
        username = EXCLUDED.username,
        display_name = EXCLUDED.display_name;

      -- Grant admin role to ADMIN_ID for internal treasury & governance checks
      INSERT INTO public.user_roles (user_id, role)
      VALUES ('${ADMIN_ID}', 'admin')
      ON CONFLICT DO NOTHING;

      -- Seed OWNER_ID with 250 purchased DOT Credits (and 500 earned, which must NOT fund campaigns)
      INSERT INTO public.dot_wallets (user_id, balance, purchased_balance, earned_balance)
      VALUES ('${OWNER_ID}', 750, 250, 500)
      ON CONFLICT (user_id) DO UPDATE SET
        balance = 750,
        purchased_balance = 250,
        earned_balance = 500;
    `);
  }, 60_000);

  afterAll(async () => {
    await db?.close();
  });

  let treasuryCampaignId = "";
  let ordinaryCampaignId = "";

  it("1. enforces strict DOT Credits funding for ordinary owners and audited internal_treasury exclusively for admins", async () => {
    // Ordinary owner cannot use internal_treasury
    const bypassErr = await expectPgReject(
      OWNER_ID,
      `SELECT public.create_and_fund_affiliate_campaign(
        'bypass-attempt', 'Bypass Campaign', 'Arise', 'approved_business', 'venture_product', 'Offer',
        'Desc', 'Obj', 'first_paid_subscription', 100, 'internal_treasury', 30, 1000, NULL,
        ARRAY['ALL_AFRICA']::text[], ARRAY['all']::text[], 'Standard', 'Terms', '/upgrades', NULL, 'Trying bypass'
      )`,
    );
    expect(bypassErr.message).toMatch(/founder or authorized internal campaign administrators/i);

    // Ordinary owner cannot fund using earned_balance (needs 300 purchased, only has 250 purchased + 500 earned)
    const insuffErr = await expectPgReject(
      OWNER_ID,
      `SELECT public.create_and_fund_affiliate_campaign(
        'arise-too-big', 'Arise Big', 'Arise', 'approved_business', 'venture_product', 'Arise Suite',
        'Desc', 'Obj', 'first_paid_subscription', 300, 'dot_credits'
      )`,
    );
    expect(insuffErr.message).toMatch(/Insufficient purchased DOT Credits/i);

    // Ordinary owner successfully reserves 150 purchased DOT Credits
    const ordinary = await asUser(OWNER_ID, async () => {
      const { rows } = await db.query<{ res: { id: string; status: string; funding_source: string } }>(
        `SELECT public.create_and_fund_affiliate_campaign(
          'arise-commerce-v1', 'Arise Commerce Launch', 'Arise Commerce', 'approved_business', 'venture_product',
          'Arise Merchant Plan', 'African commerce suite', 'Drive verified merchants',
          'first_paid_subscription', 150, 'dot_credits', 30, 1000
        ) AS res`,
      );
      return rows[0]!.res;
    });
    expect(ordinary.funding_source).toBe("dot_credits");
    expect(ordinary.status).toBe("pending_approval");
    ordinaryCampaignId = ordinary.id;

    // Owner purchased_balance decreased from 250 -> 100; earned_balance stayed 500
    const ownerWallet = await db.query<{ purchased_balance: number; earned_balance: number; balance: number }>(
      `SELECT purchased_balance, earned_balance, balance FROM public.dot_wallets WHERE user_id = $1`,
      [OWNER_ID],
    );
    expect(ownerWallet.rows[0]).toEqual({ purchased_balance: 100, earned_balance: 500, balance: 600 });

    // Admin creates audited internal_treasury campaign without touching personal DOT Credits
    const treasury = await asUser(ADMIN_ID, async () => {
      const { rows } = await db.query<{ res: { id: string; status: string; funding_source: string } }>(
        `SELECT public.create_and_fund_affiliate_campaign(
          'ping-subscriptions-v1', 'Ping Subscriptions — 10M Drive', 'Ping by DOT', 'ping_admin',
          'ping_subscription', 'Builder Plus & Builder Pro', 'Core Ping memberships',
          'Drive verified paying subscribers', 'first_paid_subscription', 5000, 'internal_treasury',
          30, 1000, NULL, ARRAY['ALL_AFRICA']::text[], ARRAY['all']::text[],
          'Pre-settlement refunds cancel reward', 'Terms', '/upgrades', NULL,
          'Founder launch sponsorship for 10 Million Man Drive'
        ) AS res`,
      );
      return rows[0]!.res;
    });
    expect(treasury.funding_source).toBe("internal_treasury");
    expect(treasury.status).toBe("active");
    treasuryCampaignId = treasury.id;

    // Verify internal_treasury wrote an immutable audit entry
    const auditRows = await asUser(ADMIN_ID, async () => {
      const { rows } = await db.query<{ action: string; reason: string }>(
        `SELECT action, reason FROM public.affiliate_audit_logs WHERE target_id = $1`,
        [treasuryCampaignId],
      );
      return rows;
    });
    expect(auditRows).toHaveLength(1);
    expect(auditRows[0]!.action).toBe("internal_treasury_campaign_funded");
  });

  it("2. enforces creator onboarding, unique referral links, click tracking, account lock, and self-referral blocking", async () => {
    // Creator applies and accepts terms
    await asUser(CREATOR_ID, async () => {
      await db.query(
        `SELECT public.apply_for_affiliate_profile(
          'amara-lagos', 'Amara Okafor', 'Nigeria', ARRAY['English','Yoruba']::text[],
          ARRAY['YouTube','X']::text[], '{"youtube":"https://youtube.com/@amara"}'::jsonb,
          42000, ARRAY['Tech & Builders']::text[], ARRAY['creator_analytics','product_testing']::text[],
          true, 'Co-design contributor', true
        )`,
      );
    });

    // Unapproved creator cannot join campaign yet
    await expectPgReject(CREATOR_ID, `SELECT public.join_affiliate_campaign($1::uuid)`, [
      treasuryCampaignId,
    ]);

    // Admin approves creator
    await asUser("service_role", async () => {
      await db.query(
        `UPDATE public.affiliate_profiles SET eligibility_status = 'approved', cohort_status = 'active' WHERE user_id = $1`,
        [CREATOR_ID],
      );
    });

    // Creator joins campaign and receives canonical /r/{creator}/{campaign} link
    const joined = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<{ res: { share_path: string; member_status: string } }>(
        `SELECT public.join_affiliate_campaign($1::uuid) AS res`,
        [treasuryCampaignId],
      );
      return rows[0]!.res;
    });
    expect(joined.member_status).toBe("active");
    expect(joined.share_path).toBe("/r/amara-lagos/ping-subscriptions-v1");

    // Anonymous visitor clicks link
    const click = await asUser(null, async () => {
      const { rows } = await db.query<{ res: { found: boolean; destination_path: string } }>(
        `SELECT public.record_affiliate_click('amara-lagos', 'ping-subscriptions-v1', 'fp_visitor_1', 'x.com', 'NG') AS res`,
      );
      return rows[0]!.res;
    });
    expect(click.found).toBe(true);
    expect(click.destination_path).toBe("/upgrades");

    // Creator self-referral MUST be blocked
    const selfRef = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<{ res: { attributed: boolean; reason: string } }>(
        `SELECT public.claim_affiliate_attribution('amara-lagos', 'ping-subscriptions-v1') AS res`,
      );
      return rows[0]!.res;
    });
    expect(selfRef.attributed).toBe(false);
    expect(selfRef.reason).toBe("self_referral_blocked");

    // Legitimate buyer claims attribution
    const claimed = await asUser(BUYER_ID, async () => {
      const { rows } = await db.query<{ res: { attributed: boolean; attribution_id: string } }>(
        `SELECT public.claim_affiliate_attribution('amara-lagos', 'ping-subscriptions-v1') AS res`,
      );
      return rows[0]!.res;
    });
    expect(claimed.attributed).toBe(true);
    expect(claimed.attribution_id).toBeTruthy();
  });

  it("3. enforces server-only conversion math (10% net of tax, no renewals, idempotent), atomic settlement, and refund reversals", async () => {
    // Authenticated browser user CANNOT invoke server-only conversion or settlement RPCs
    await expectPgReject(
      CREATOR_ID,
      `SELECT public.process_affiliate_conversion($1::uuid, $2::uuid, 'builder_pro', 'pay_forged', 4900, 0, 'USD')`,
      [BUYER_ID, treasuryCampaignId],
    );

    // Renewal is strictly disqualified (0 DOT Diamonds)
    const renewal = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { status: string; calculated_diamonds: number } }>(
        `SELECT public.process_affiliate_conversion(
          $1::uuid, $2::uuid, 'builder_pro', 'pay_renewal_001', 4900, 400, 'USD',
          'subscription_renewal', true, false, 0
        ) AS res`,
        [BUYER_ID, treasuryCampaignId],
      );
      return rows[0]!.res;
    });
    expect(renewal.status).toBe("disqualified_renewal");
    expect(Number(renewal.calculated_diamonds)).toBe(0);

    // First qualifying Builder Pro purchase: gross $54.00, tax $4.00 => net $50.00 => 10% = 5.00 DOT Diamonds
    const first = await asUser("service_role", async () => {
      const { rows } = await db.query<{
        res: { status: string; liability_id: string; calculated_diamonds: number; public_referral_ref: string };
      }>(
        `SELECT public.process_affiliate_conversion(
          $1::uuid, $2::uuid, 'builder_pro', 'pay_pro_first_001', 5400, 400, 'USD',
          'first_paid_subscription', false, false, 0
        ) AS res`,
        [BUYER_ID, treasuryCampaignId],
      );
      return rows[0]!.res;
    });
    expect(first.status).toBe("liability_created");
    expect(Number(first.calculated_diamonds)).toBe(5);

    // Exact duplicate payment reference is idempotent
    const dup = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { status: string } }>(
        `SELECT public.process_affiliate_conversion(
          $1::uuid, $2::uuid, 'builder_pro', 'pay_pro_first_001', 5400, 400, 'USD',
          'first_paid_subscription', false, false, 0
        ) AS res`,
        [BUYER_ID, treasuryCampaignId],
      );
      return rows[0]!.res;
    });
    expect(dup.status).toBe("already_processed");

    // Atomic settlement debits campaign budget pending liability & credits creator DOT Diamonds
    const settled = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { status: string; diamonds_settled: number } }>(
        `SELECT public.settle_affiliate_reward($1::uuid, $2::uuid) AS res`,
        [first.liability_id, ADMIN_ID],
      );
      return rows[0]!.res;
    });
    expect(settled.status).toBe("settled");
    expect(Number(settled.diamonds_settled)).toBe(5);

    // Creator diamond wallet has 5 available diamonds; creator DOT Credits wallet untouched
    const creatorDiamonds = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<{ available_diamonds: string; pending_diamonds: string }>(
        `SELECT available_diamonds::text, pending_diamonds::text FROM public.affiliate_diamond_wallets`,
      );
      return rows[0]!;
    });
    expect(Number(creatorDiamonds.available_diamonds)).toBe(5);
    expect(Number(creatorDiamonds.pending_diamonds)).toBe(0);

    // Privacy-preserving referral view exposes anonymized referral ref without buyer user_id or email
    const summaryRows = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<Record<string, unknown>>(
        `SELECT * FROM public.affiliate_creator_referral_summary WHERE referral_id = $1`,
        [first.public_referral_ref],
      );
      return rows;
    });
    expect(summaryRows).toHaveLength(1);
    expect(summaryRows[0]!.referred_user_id).toBeUndefined();
    expect(summaryRows[0]!.reward_status).toBe("settled");

    // Refund reverses post-settlement diamonds cleanly via append-only reversal entry
    const reversed = await asUser("service_role", async () => {
      const { rows } = await db.query<{ res: { status: string; recovery_shortfall: number } }>(
        `SELECT public.reverse_affiliate_conversion('pay_pro_first_001', 'Customer chargeback', true, $1::uuid) AS res`,
        [ADMIN_ID],
      );
      return rows[0]!.res;
    });
    expect(reversed.status).toBe("reversed");
    expect(Number(reversed.recovery_shortfall)).toBe(0);

    const afterRev = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<{ available_diamonds: string; lifetime_reversed_diamonds: string }>(
        `SELECT available_diamonds::text, lifetime_reversed_diamonds::text FROM public.affiliate_diamond_wallets`,
      );
      return rows[0]!;
    });
    expect(Number(afterRev.available_diamonds)).toBe(0);
    expect(Number(afterRev.lifetime_reversed_diamonds)).toBe(5);
  });

  it("4. enforces append-only ledger immutability, feedback submission, and strict cross-creator / cross-owner RLS isolation", async () => {
    // Append-only triggers block UPDATE & DELETE even for service_role
    const updateLedgerErr = await expectPgReject(
      "service_role",
      `UPDATE public.affiliate_reward_transactions SET amount = 999999`,
    );
    expect(updateLedgerErr.message).toMatch(/strictly append-only/i);

    const deleteAuditErr = await expectPgReject(
      "service_role",
      `DELETE FROM public.affiliate_audit_logs`,
    );
    expect(deleteAuditErr.message).toMatch(/strictly append-only/i);

    // Other creator cannot read Amara's diamond wallet or campaign owner's budget
    const otherWallets = await asUser(OTHER_CREATOR_ID, async () => {
      const { rows } = await db.query(`SELECT * FROM public.affiliate_diamond_wallets`);
      return rows;
    });
    expect(otherWallets).toHaveLength(0);

    const otherBudgets = await asUser(OTHER_CREATOR_ID, async () => {
      const { rows } = await db.query(
        `SELECT * FROM public.affiliate_campaign_budgets WHERE campaign_id = $1`,
        [ordinaryCampaignId],
      );
      return rows;
    });
    expect(otherBudgets).toHaveLength(0);

    // Structured co-design feedback creates AF-YYYYMMDD-XXXX reference isolated to creator + admins
    const fb = await asUser(CREATOR_ID, async () => {
      const { rows } = await db.query<{ res: { reference_number: string; status: string } }>(
        `SELECT public.submit_affiliate_feedback(
          'creator_analytics', 'feature_request', 'high',
          'Add cohort retention chart', 'Show 30-day verified conversion breakdown by country.'
        ) AS res`,
      );
      return rows[0]!.res;
    });
    expect(fb.reference_number).toMatch(/^AF-\d{8}-[A-F0-9]{4}$/);
    expect(fb.status).toBe("submitted");

    const otherFb = await asUser(OTHER_CREATOR_ID, async () => {
      const { rows } = await db.query(`SELECT * FROM public.affiliate_feedback`);
      return rows;
    });
    expect(otherFb).toHaveLength(0);
  });
});
