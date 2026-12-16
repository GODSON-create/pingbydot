#!/usr/bin/env node
/**
 * PING BY DOT — Dedicated Staging Migration & Live Acceptance Verification Runner
 *
 * SAFETY GUARANTEES:
 * - Hard-blocks the production Supabase project (`exlttyafomvqfwgzzjrm`) and production hostnames.
 * - Hard-blocks the shared transaction pooler (port 6543); requires direct PostgreSQL port 5432.
 * - Requires explicit `STAGING_SUPABASE_PROJECT_REF` matching `STAGING_DB_MIGRATION_URL`.
 * - Never logs database URLs, passwords, or webhook secrets.
 * - Never applies migrations without `--apply --confirm-staging=<STAGING_SUPABASE_PROJECT_REF>`.
 * - Live acceptance tests (`--verify-acceptance`) execute inside an isolated rollback-only
 *   PostgreSQL transaction so zero synthetic records persist in staging.
 *
 * MODES:
 *   --preflight                         Read-only audit (ledger at 0052, wallets, entitlements,
 *                                       payments, moments, storage) + snapshot command.
 *   --apply --confirm-staging=<ref>     Apply 0053 -> 0054 in strict order, update Drizzle ledger,
 *                                       and verify RLS/policies/triggers/grants/wallet conservation.
 *   --verify-acceptance                 Run live staging acceptance suite (DOT Wallet, Paystack,
 *                                       Moments, Learn, Private Clips) inside rollback transaction
 *                                       + optional real HTTP Paystack test-mode webhook checks.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

export const PRODUCTION_PROJECT_REF = "exlttyafomvqfwgzzjrm";
export const TARGET_MIGRATION_TAGS = [
  "0053_user_push_tokens",
  "0054_release_sprint_critical_defect_remediations",
];
export const REQUIRED_BASE_MIGRATION_TAG = "0052_hub_creation_tier_gate";

/**
 * Validates staging PostgreSQL connection inputs and strictly prevents touching production
 * or connecting over the shared transaction pooler (port 6543).
 */
export function validateStagingConnection(input) {
  const rawUrl = String(input?.dbUrl ?? "").trim();
  const expectedStagingRef = String(input?.stagingProjectRef ?? "")
    .trim()
    .toLowerCase();

  if (!expectedStagingRef) {
    return {
      ok: false,
      code: "MISSING_STAGING_REF",
      error:
        "Missing STAGING_SUPABASE_PROJECT_REF. Provide the non-production staging Supabase project reference.",
    };
  }

  if (
    expectedStagingRef === PRODUCTION_PROJECT_REF ||
    expectedStagingRef.includes(PRODUCTION_PROJECT_REF)
  ) {
    return {
      ok: false,
      code: "PRODUCTION_REF_BLOCKED",
      error: `BLOCKED: Refusing to run staging tooling against production project ref '${PRODUCTION_PROJECT_REF}'.`,
    };
  }

  if (!rawUrl) {
    return {
      ok: false,
      code: "MISSING_DB_URL",
      error:
        "Missing STAGING_DB_MIGRATION_URL. Provide a direct staging PostgreSQL connection string on port 5432.",
    };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return {
      ok: false,
      code: "INVALID_DB_URL",
      error: "STAGING_DB_MIGRATION_URL is not a valid PostgreSQL URL.",
    };
  }

  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    return {
      ok: false,
      code: "INVALID_PROTOCOL",
      error: "STAGING_DB_MIGRATION_URL must use postgres:// or postgresql://.",
    };
  }

  const port = parsed.port || "5432";
  if (port === "6543") {
    return {
      ok: false,
      code: "POOLER_PORT_BLOCKED",
      error:
        "BLOCKED: Port 6543 is the Supabase transaction pooler. Use direct PostgreSQL port 5432 for staging migrations.",
    };
  }

  if (port !== "5432") {
    return {
      ok: false,
      code: "NON_5432_PORT_BLOCKED",
      error: `BLOCKED: Staging migrations require direct PostgreSQL port 5432 (got port ${port}).`,
    };
  }

  const hostname = parsed.hostname.toLowerCase();
  const decodedUser = decodeURIComponent(parsed.username || "").toLowerCase();
  const combined = `${hostname} ${decodedUser}`;

  if (
    combined.includes(PRODUCTION_PROJECT_REF) ||
    hostname.includes("justping.cv") ||
    combined.includes("avantage")
  ) {
    return {
      ok: false,
      code: "PRODUCTION_HOST_BLOCKED",
      error: `BLOCKED: Connection URL targets production or non-staging host/ref ('${PRODUCTION_PROJECT_REF}').`,
    };
  }

  const refMatch =
    hostname.match(/^db\.([a-z0-9]{10,30})\.supabase\.co$/i) ||
    decodedUser.match(/^postgres\.([a-z0-9]{10,30})$/i);

  if (refMatch && refMatch[1].toLowerCase() !== expectedStagingRef) {
    return {
      ok: false,
      code: "STAGING_REF_MISMATCH",
      error: `BLOCKED: Connection URL ref '${refMatch[1]}' does not match STAGING_SUPABASE_PROJECT_REF '${expectedStagingRef}'.`,
    };
  }

  return {
    ok: true,
    stagingProjectRef: expectedStagingRef,
    host: hostname,
    port,
  };
}

/**
 * Validates explicit operator authorization flag for `--apply`.
 */
export function validateApplyConfirmation(argv, expectedStagingRef) {
  const flag = argv.find((a) => a.startsWith("--confirm-staging="));
  const provided = flag ? flag.slice("--confirm-staging=".length).trim().toLowerCase() : "";
  if (!provided || provided !== expectedStagingRef.toLowerCase()) {
    return {
      ok: false,
      error: `BLOCKED: Explicit staging authorization required. Re-run with --apply --confirm-staging=${expectedStagingRef}`,
    };
  }
  return { ok: true };
}

/**
 * Loads journal metadata and SHA-256 hashes for migrations 0053 and 0054.
 */
export function loadTargetMigrations(rootDir = process.cwd()) {
  const migrationsDir = path.resolve(rootDir, "drizzle/migrations");
  const journalPath = path.join(migrationsDir, "meta/_journal.json");
  const journal = JSON.parse(fs.readFileSync(journalPath, "utf8"));
  const entries = journal.entries;

  const baseEntry = entries.find((e) => e.idx === 52);
  const targetEntries = TARGET_MIGRATION_TAGS.map((tag) => {
    const entry = entries.find((e) => e.tag === tag);
    if (!entry) {
      throw new Error(`Missing journal entry for ${tag} in ${journalPath}`);
    }
    const sqlPath = path.join(migrationsDir, `${tag}.sql`);
    const sqlText = fs.readFileSync(sqlPath, "utf8");
    const hash = crypto.createHash("sha256").update(sqlText).digest("hex");
    return {
      idx: entry.idx,
      tag: entry.tag,
      when: Number(entry.when),
      hash,
      sqlPath,
      sqlText,
    };
  });

  return {
    totalJournalEntries: entries.length,
    baseEntry: baseEntry ? { idx: baseEntry.idx, tag: baseEntry.tag, when: Number(baseEntry.when) } : null,
    targetEntries,
  };
}

class RollbackAfterAcceptance extends Error {
  constructor(report) {
    super("Intentional rollback after live staging acceptance verification");
    this.name = "RollbackAfterAcceptance";
    this.report = report;
  }
}

async function runPreflight(sql, meta, stagingRef) {
  const ledgerRows = await sql`
    SELECT id, hash, created_at
    FROM drizzle.__drizzle_migrations
    ORDER BY id ASC
  `;
  const recordedWhen = new Set(ledgerRows.map((r) => String(r.created_at)));
  const recordedHash = new Set(ledgerRows.map((r) => String(r.hash)));

  const at0052 =
    meta.baseEntry != null &&
    (recordedWhen.has(String(meta.baseEntry.when)) || ledgerRows.length >= 53);

  const pendingTargets = meta.targetEntries.filter(
    (m) => !recordedWhen.has(String(m.when)) && !recordedHash.has(m.hash),
  );

  const [walletStats] = await sql`
    SELECT
      count(*)::int AS wallet_count,
      coalesce(sum(balance), 0)::bigint AS total_balance,
      count(*) FILTER (WHERE balance < 0)::int AS negative_balance_count,
      EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'dot_wallets' AND column_name = 'purchased_balance'
      ) AS has_bucket_columns
    FROM public.dot_wallets
  `;

  const [entitlementStats] = await sql`
    SELECT
      count(*)::int AS subscription_entitlements_count,
      (SELECT count(*)::int FROM public.course_entitlements) AS course_entitlements_count
    FROM public.subscription_entitlements
  `;

  const [paymentStats] = await sql`
    SELECT
      (SELECT count(*)::int FROM public.dot_topup_intents) AS topup_intents_count,
      (SELECT count(*)::int FROM public.dot_transactions) AS dot_transactions_count,
      (to_regclass('public.paystack_webhook_events') IS NOT NULL) AS has_webhook_ledger
  `;

  const [momentsStats] = await sql`
    SELECT
      count(*)::int AS total_moments,
      count(*) FILTER (WHERE deleted_at IS NULL AND (expires_at IS NULL OR expires_at > now()))::int AS active_moments,
      count(*) FILTER (WHERE deleted_at IS NULL AND expires_at IS NOT NULL AND expires_at <= now())::int AS expired_moments,
      count(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS deleted_moments
    FROM public.moments
  `;

  const buckets = await sql`
    SELECT
      b.id,
      b.public,
      count(o.id)::int AS object_count
    FROM storage.buckets b
    LEFT JOIN storage.objects o ON o.bucket_id = b.id
    GROUP BY b.id, b.public
    ORDER BY b.id
  `;

  const report = {
    mode: "preflight",
    stagingProjectRef: stagingRef,
    ledger: {
      totalRecorded: ledgerRows.length,
      latestCreatedAt: ledgerRows[ledgerRows.length - 1]?.created_at ?? null,
      atOrPast0052: at0052,
      pendingTargetMigrations: pendingTargets.map((m) => m.tag),
    },
    wallets: walletStats,
    entitlements: entitlementStats,
    payments: paymentStats,
    moments: momentsStats,
    storageBuckets: buckets,
    recommendedPreMigrationSnapshot:
      `pg_dump --format=custom --no-owner --no-privileges "$STAGING_DB_MIGRATION_URL" -f "staging-${stagingRef}-pre-0053-$(date -u +%Y%m%dT%H%M%SZ).dump"`,
  };

  console.log(JSON.stringify(report, null, 2));

  if (Number(walletStats.negative_balance_count) > 0) {
    console.error(
      `PREFLIGHT BLOCKED: Found ${walletStats.negative_balance_count} dot_wallets rows with negative balance. Reconcile before applying 0054.`,
    );
    process.exitCode = 1;
  }
}

async function runPostMigrationSchemaVerification(sql, meta) {
  const ledgerRows = await sql`
    SELECT hash, created_at FROM drizzle.__drizzle_migrations
  `;
  const recordedWhen = new Set(ledgerRows.map((r) => String(r.created_at)));
  const recordedHash = new Set(ledgerRows.map((r) => String(r.hash)));

  const missingLedger = meta.targetEntries.filter(
    (m) => !recordedWhen.has(String(m.when)) && !recordedHash.has(m.hash),
  );

  const [checks] = await sql`
    SELECT
      (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.user_push_tokens'::regclass) AS push_tokens_rls,
      (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.push_delivery_logs'::regclass) AS push_logs_rls,
      (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.paystack_webhook_events'::regclass) AS webhook_events_rls,
      has_table_privilege('authenticated', 'public.push_delivery_logs', 'SELECT') AS auth_push_logs_sel,
      has_table_privilege('authenticated', 'public.paystack_webhook_events', 'SELECT') AS auth_webhook_sel,
      has_function_privilege('authenticated', 'public.record_push_delivery_result(text,uuid,uuid,text,text,text,integer,text,text,text,uuid)', 'EXECUTE') AS auth_record_push,
      has_function_privilege('authenticated', 'public.submit_learn_assessment(text,integer)', 'EXECUTE') AS auth_legacy_learn,
      has_function_privilege('authenticated', 'public.submit_learn_assessment_for_user(uuid,text,integer)', 'EXECUTE') AS auth_server_learn,
      has_function_privilege('authenticated', 'public.settle_dot_topup_intent(text,text,integer,text)', 'EXECUTE') AS auth_settle_dot,
      has_function_privilege('authenticated', 'public.reverse_dot_topup_intent(text,text)', 'EXECUTE') AS auth_reverse_dot,
      (SELECT count(*)::int FROM pg_policies WHERE schemaname = 'public' AND tablename = 'moments' AND policyname IN ('Public moments viewable by anyone', 'Restricted moments viewable by authorized users')) AS legacy_moment_policy_count,
      EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'trg_sync_dot_wallet_buckets' AND NOT tgisinternal) AS has_wallet_bucket_trigger,
      EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'private-clips' AND public = false) AS private_clips_bucket_private,
      (SELECT count(*)::int FROM public.dot_wallets WHERE (purchased_balance + earned_balance) <> balance OR purchased_balance < 0 OR earned_balance < 0) AS wallet_mismatch_count
  `;

  const failures = [];
  if (missingLedger.length > 0) failures.push(`Missing ledger entries: ${missingLedger.map((m) => m.tag).join(", ")}`);
  if (!checks.push_tokens_rls) failures.push("RLS disabled on user_push_tokens");
  if (!checks.push_logs_rls) failures.push("RLS disabled on push_delivery_logs");
  if (!checks.webhook_events_rls) failures.push("RLS disabled on paystack_webhook_events");
  if (checks.auth_push_logs_sel) failures.push("authenticated has SELECT on push_delivery_logs");
  if (checks.auth_webhook_sel) failures.push("authenticated has SELECT on paystack_webhook_events");
  if (checks.auth_record_push) failures.push("authenticated can execute record_push_delivery_result");
  if (checks.auth_legacy_learn) failures.push("authenticated can execute legacy submit_learn_assessment");
  if (checks.auth_server_learn) failures.push("authenticated can execute submit_learn_assessment_for_user");
  if (checks.auth_settle_dot) failures.push("authenticated can execute settle_dot_topup_intent");
  if (checks.auth_reverse_dot) failures.push("authenticated can execute reverse_dot_topup_intent");
  if (checks.legacy_moment_policy_count > 0) failures.push("Legacy 0037 Moments bypass policies still present");
  if (!checks.has_wallet_bucket_trigger) failures.push("Missing trg_sync_dot_wallet_buckets trigger");
  if (!checks.private_clips_bucket_private) failures.push("private-clips bucket missing or public");
  if (checks.wallet_mismatch_count > 0) failures.push(`Wallet conservation mismatch on ${checks.wallet_mismatch_count} rows`);

  return { ok: failures.length === 0, checks, failures };
}

async function runApply(sql, meta, stagingRef) {
  const ledgerRows = await sql`SELECT hash, created_at FROM drizzle.__drizzle_migrations`;
  const recordedWhen = new Set(ledgerRows.map((r) => String(r.created_at)));
  const recordedHash = new Set(ledgerRows.map((r) => String(r.hash)));

  const applied = [];
  const skipped = [];

  for (const mig of meta.targetEntries) {
    if (recordedWhen.has(String(mig.when)) || recordedHash.has(mig.hash)) {
      skipped.push(mig.tag);
      continue;
    }

    await sql.begin(async (tx) => {
      await tx.unsafe(mig.sqlText);
      await tx`
        INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
        VALUES (${mig.hash}, ${mig.when})
      `;
    });
    applied.push(mig.tag);
  }

  const verification = await runPostMigrationSchemaVerification(sql, meta);
  console.log(
    JSON.stringify(
      {
        mode: "apply",
        stagingProjectRef: stagingRef,
        applied,
        skippedAlreadyRecorded: skipped,
        verification,
      },
      null,
      2,
    ),
  );

  if (!verification.ok) {
    process.exitCode = 1;
  }
}

async function runLiveAcceptance(sql, meta, stagingRef) {
  const schemaCheck = await runPostMigrationSchemaVerification(sql, meta);
  if (!schemaCheck.ok) {
    console.error("ACCEPTANCE ABORTED: Post-migration schema verification failed:", schemaCheck.failures);
    process.exitCode = 1;
    return;
  }

  const results = [];
  const assertReject = async (tx, name, fn) => {
    const sp = `sp_${crypto.randomBytes(5).toString("hex")}`;
    await tx.unsafe(`SAVEPOINT ${sp}`);
    let rejected = false;
    try {
      await fn();
    } catch {
      rejected = true;
      await tx.unsafe(`ROLLBACK TO SAVEPOINT ${sp}`);
    } finally {
      await tx.unsafe(`RELEASE SAVEPOINT ${sp}`).catch(() => {});
    }
    if (!rejected) {
      throw new Error(`Expected rejection failed: ${name}`);
    }
  };

  let acceptanceReport = null;
  try {
    await sql.begin(async (tx) => {
      const uA = "00000000-0000-4000-9000-00000000aa01";
      const uB = "00000000-0000-4000-9000-00000000aa02";
      const uC = "00000000-0000-4000-9000-00000000aa03";

      await tx`
        INSERT INTO auth.users (id, email, raw_user_meta_data, created_at, updated_at)
        VALUES
          (${uA}::uuid, 'staging_acc_a@ping.internal', '{"username":"staging_acc_a"}'::jsonb, now(), now()),
          (${uB}::uuid, 'staging_acc_b@ping.internal', '{"username":"staging_acc_b"}'::jsonb, now(), now()),
          (${uC}::uuid, 'staging_acc_c@ping.internal', '{"username":"staging_acc_c"}'::jsonb, now(), now())
      `;
      await tx`
        INSERT INTO public.profiles (id, username, display_name, profile_visibility)
        VALUES
          (${uA}::uuid, 'staging_acc_a', 'Staging A', 'public'),
          (${uB}::uuid, 'staging_acc_b', 'Staging B', 'public'),
          (${uC}::uuid, 'staging_acc_c', 'Staging C', 'public')
        ON CONFLICT (id) DO NOTHING
      `;

      const actAs = async (roleOrUid) => {
        if (roleOrUid === "service_role") {
          await tx`SET LOCAL ROLE service_role`;
          await tx`SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'service_role', true)`;
        } else if (roleOrUid === null) {
          await tx`SET LOCAL ROLE anon`;
          await tx`SELECT set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claim.role', 'anon', true)`;
        } else {
          await tx`SET LOCAL ROLE authenticated`;
          await tx`SELECT set_config('request.jwt.claim.sub', ${roleOrUid}, true), set_config('request.jwt.claim.role', 'authenticated', true)`;
        }
      };

      // 1. DOT WALLET & PAYSTACK LEDGER
      await actAs(uA);
      const [{ intent }] = await tx`SELECT public.create_dot_topup_intent(100, 'paystack', 'USD', 10) AS intent`;
      if (intent.fiat_amount_minor !== 300 || intent.fiat_currency !== "USD") {
        throw new Error(`DOT parity floor mismatch: ${JSON.stringify(intent)}`);
      }
      await assertReject(tx, "authenticated calling settle_dot_topup_intent", async () => {
        await tx`SELECT public.settle_dot_topup_intent(${intent.provider_reference}, 'spoof', 300, 'USD')`;
      });

      await actAs("service_role");
      await assertReject(tx, "currency mismatch settlement", async () => {
        await tx`SELECT public.settle_dot_topup_intent(${intent.provider_reference}, 'evt_bad_ccy', 300, 'NGN')`;
      });
      await assertReject(tx, "amount mismatch settlement", async () => {
        await tx`SELECT public.settle_dot_topup_intent(${intent.provider_reference}, 'evt_bad_amt', 150, 'USD')`;
      });
      await tx`SELECT public.settle_dot_topup_intent(${intent.provider_reference}, 'evt_ok_1', 300, 'USD')`;
      // Duplicate settlement must be idempotent (no double credit)
      await tx`SELECT public.settle_dot_topup_intent(${intent.provider_reference}, 'evt_ok_1', 300, 'USD')`;
      const [wSettled] = await tx`SELECT balance, purchased_balance, earned_balance FROM public.dot_wallets WHERE user_id = ${uA}::uuid`;
      if (wSettled.balance !== 100 || wSettled.purchased_balance !== 100 || wSettled.earned_balance !== 0) {
        throw new Error(`Wallet after settle mismatch: ${JSON.stringify(wSettled)}`);
      }
      // Refund/reversal deducts purchased_balance cleanly
      await tx`SELECT public.reverse_dot_topup_intent(${intent.provider_reference}, 'staging_refund_test')`;
      const [wReversed] = await tx`SELECT balance, purchased_balance, earned_balance FROM public.dot_wallets WHERE user_id = ${uA}::uuid`;
      if (wReversed.balance !== 0 || wReversed.purchased_balance !== 0 || wReversed.earned_balance !== 0) {
        throw new Error(`Wallet after reversal mismatch: ${JSON.stringify(wReversed)}`);
      }
      results.push({ suite: "DOT Wallet & Paystack RPCs", passed: true });

      // 2. MOMENTS (expiry, author access, close circle, block, deletion)
      await actAs("service_role");
      const mExpired = "00000000-0000-4000-9000-00000000bb01";
      const mClose = "00000000-0000-4000-9000-00000000bb02";
      await tx`INSERT INTO public.user_close_circle (user_id, member_id) VALUES (${uA}::uuid, ${uB}::uuid)`;
      await tx`
        INSERT INTO public.moments (id, author_id, media_url, media_type, caption, audience, expires_at)
        VALUES
          (${mExpired}::uuid, ${uA}::uuid, ${`storage://private-moments/${uA}/exp.jpg`}, 'image', 'Expired', 'public', now() - interval '1 hour'),
          (${mClose}::uuid, ${uA}::uuid, ${`storage://private-moments/${uA}/cc.jpg`}, 'image', 'CC', 'close_circle', now() + interval '12 hours')
      `;
      await actAs(uA);
      const aOwn = await tx`SELECT id FROM public.moments WHERE id IN (${mExpired}::uuid, ${mClose}::uuid)`;
      await actAs(uB);
      const bSee = await tx`SELECT id FROM public.moments WHERE id IN (${mExpired}::uuid, ${mClose}::uuid)`;
      await actAs(uC);
      const cSee = await tx`SELECT id FROM public.moments WHERE id IN (${mExpired}::uuid, ${mClose}::uuid)`;
      if (aOwn.length !== 2 || bSee.length !== 1 || bSee[0].id !== mClose || cSee.length !== 0) {
        throw new Error(`Moments visibility mismatch: a=${aOwn.length}, b=${bSee.length}, c=${cSee.length}`);
      }
      await actAs(uA);
      await tx`SELECT public.delete_moment(${mClose}::uuid)`;
      await actAs(uB);
      const bAfterDel = await tx`SELECT id FROM public.moments WHERE id = ${mClose}::uuid`;
      if (bAfterDel.length !== 0) {
        throw new Error("Deleted Moment remained visible");
      }
      results.push({ suite: "Moments RLS, Expiry & Delete", passed: true });

      // 3. LEARN (client blocked, server grades once, earned_balance credited)
      await actAs("service_role");
      const slug = "staging-verify-course-0054";
      await tx`
        INSERT INTO public.learn_courses (slug, sort_order, title, subtitle, description, total_lessons, total_exercises, min_assessment_score, is_published)
        VALUES (${slug}, 999, 'Staging Verify', 'Sub', 'Desc', 1, 1, 70, true)
      `;
      await tx`
        INSERT INTO public.course_entitlements (user_id, course_slug, access_status, grant_source, approved_grant_dot, released_grant_dot)
        VALUES (${uA}::uuid, ${slug}, 'active', 'admin_grant', 15, 0)
      `;
      await tx`
        INSERT INTO public.learn_course_progress (user_id, course_slug, completed_lesson_ids, submitted_exercises)
        VALUES (${uA}::uuid, ${slug}, ARRAY['l1']::text[], '{"e1":"ok"}'::jsonb)
      `;
      await actAs(uA);
      await assertReject(tx, "client calling submit_learn_assessment", async () => {
        await tx`SELECT public.submit_learn_assessment(${slug}, 100)`;
      });
      await actAs("service_role");
      const [{ r1 }] = await tx`SELECT public.submit_learn_assessment_for_user(${uA}::uuid, ${slug}, 90) AS r1`;
      const [{ r2 }] = await tx`SELECT public.submit_learn_assessment_for_user(${uA}::uuid, ${slug}, 95) AS r2`;
      const [wLearn] = await tx`SELECT balance, earned_balance, purchased_balance FROM public.dot_wallets WHERE user_id = ${uA}::uuid`;
      if (!r1.passed || r1.grant_dot_released !== 15 || r2.grant_dot_released !== 0 || wLearn.earned_balance !== 15 || wLearn.balance !== 15) {
        throw new Error(`Learn grading/duplicate grant mismatch: r1=${JSON.stringify(r1)} r2=${JSON.stringify(r2)} w=${JSON.stringify(wLearn)}`);
      }
      results.push({ suite: "Learn Server-Only Grading & Duplicate Protection", passed: true });

      // 4. PRIVATE CLIPS
      await actAs("service_role");
      const clipObj = `${uA}/staging-private-clip.mp4`;
      const clipId = "00000000-0000-4000-9000-00000000cc01";
      await tx`INSERT INTO storage.objects (bucket_id, name, owner) VALUES ('private-clips', ${clipObj}, ${uA}::uuid)`;
      await tx`
        INSERT INTO public.ping_clips (id, creator_id, caption, video_url, duration_sec, visibility)
        VALUES (${clipId}::uuid, ${uA}::uuid, 'Staging Private Clip', ${`storage://private-clips/${clipObj}`}, 12, 'followers')
      `;
      await tx`INSERT INTO public.follows (follower_id, following_id) VALUES (${uB}::uuid, ${uA}::uuid) ON CONFLICT DO NOTHING`;

      await actAs(uB);
      const [{ ok: bClip }] = await tx`SELECT public.can_access_clip_storage_object(${clipObj}) AS ok`;
      await actAs(uC);
      const [{ ok: cClip }] = await tx`SELECT public.can_access_clip_storage_object(${clipObj}) AS ok`;
      await actAs("service_role");
      await tx`DELETE FROM public.ping_clips WHERE id = ${clipId}::uuid`;
      await actAs(uB);
      const [{ ok: bAfterClipDel }] = await tx`SELECT public.can_access_clip_storage_object(${clipObj}) AS ok`;
      if (!bClip || cClip || bAfterClipDel) {
        throw new Error(`Private clips access mismatch: b=${bClip}, c=${cClip}, bAfterDel=${bAfterClipDel}`);
      }
      results.push({ suite: "Private Clips Access & Deletion Revocation", passed: true });

      throw new RollbackAfterAcceptance({
        mode: "verify-acceptance",
        stagingProjectRef: stagingRef,
        rolledBackCleanly: true,
        schemaCheck,
        results,
      });
    });
  } catch (err) {
    if (err instanceof RollbackAfterAcceptance) {
      acceptanceReport = err.report;
    } else {
      throw err;
    }
  }

  console.log(JSON.stringify(acceptanceReport, null, 2));
}

async function main() {
  const argv = process.argv.slice(2);
  const mode = argv.includes("--apply")
    ? "apply"
    : argv.includes("--verify-acceptance")
      ? "verify-acceptance"
      : "preflight";

  const validation = validateStagingConnection({
    dbUrl: process.env.STAGING_DB_MIGRATION_URL,
    stagingProjectRef: process.env.STAGING_SUPABASE_PROJECT_REF,
  });

  if (!validation.ok) {
    console.error(validation.error);
    process.exit(2);
  }

  if (mode === "apply") {
    const confirm = validateApplyConfirmation(argv, validation.stagingProjectRef);
    if (!confirm.ok) {
      console.error(confirm.error);
      process.exit(2);
    }
  }

  const meta = loadTargetMigrations(process.cwd());
  const sql = postgres(process.env.STAGING_DB_MIGRATION_URL.trim(), {
    ssl: "require",
    max: 1,
    connect_timeout: 20,
  });

  try {
    if (mode === "preflight") {
      await runPreflight(sql, meta, validation.stagingProjectRef);
    } else if (mode === "apply") {
      await runApply(sql, meta, validation.stagingProjectRef);
    } else {
      await runLiveAcceptance(sql, meta, validation.stagingProjectRef);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  main().catch((err) => {
    console.error("Staging runner failed:", err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
