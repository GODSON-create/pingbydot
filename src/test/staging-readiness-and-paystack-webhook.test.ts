// @vitest-environment node
import crypto from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
// @ts-expect-error ESM script without .d.ts declaration file
import * as stagingRunner from "../../scripts/staging-migrate-and-verify.mjs";

const {
  PRODUCTION_PROJECT_REF,
  loadTargetMigrations,
  validateApplyConfirmation,
  validateStagingConnection,
} = stagingRunner as {
  PRODUCTION_PROJECT_REF: string;
  validateStagingConnection: (input: { dbUrl?: string; stagingProjectRef?: string }) => {
    ok: boolean;
    code?: string;
    port?: string;
    error?: string;
  };
  validateApplyConfirmation: (
    argv: string[],
    expectedStagingRef: string,
  ) => { ok: boolean; error?: string };
  loadTargetMigrations: (rootDir?: string) => {
    totalJournalEntries: number;
    baseEntry: { idx: number; tag: string; when: number } | null;
    targetEntries: Array<{ idx: number; tag: string; when: number; hash: string }>;
  };
};

const recordedEvents = new Set<string>();
const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
let rpcBehavior: Record<string, { data?: unknown; error?: { message: string } | null }> = {};

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: (table: string) => {
      if (table !== "paystack_webhook_events") {
        throw new Error(`Unexpected table: ${table}`);
      }
      return {
        insert: async (row: { event_key: string }) => {
          if (recordedEvents.has(row.event_key)) {
            return { error: { code: "23505", message: "duplicate key value" } };
          }
          recordedEvents.add(row.event_key);
          return { error: null };
        },
        update: () => ({
          eq: async () => ({ error: null }),
        }),
        delete: () => ({
          eq: async (_col: string, val: string) => {
            recordedEvents.delete(val);
            return { error: null };
          },
        }),
      };
    },
    rpc: async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      const res = rpcBehavior[fn] ?? { data: { status: "settled" }, error: null };
      return { data: res.data ?? null, error: res.error ?? null };
    },
  },
}));

import { Route as PaystackWebhookRoute } from "@/routes/api/webhooks/paystack";

function signPaystackModern(
  rawBody: string,
  secret: string,
  timestampSec = Math.floor(Date.now() / 1000),
): string {
  const mac = crypto
    .createHmac("sha512", secret)
    .update(`${timestampSec}.${rawBody}`)
    .digest("hex");
  return `t=${timestampSec},v1=whk_staging1:${mac}`;
}

function signPaystackLegacy(rawBody: string, secret: string): string {
  return crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
}

async function invokePaystackWebhook(
  rawBody: string,
  headersExtra: Record<string, string> = {},
) {
  const handlers = (
    PaystackWebhookRoute.options as unknown as {
      server: { handlers: { POST: (ctx: { request: Request }) => Promise<Response> } };
    }
  ).server.handlers;
  const req = new Request("https://staging.justping.cv/app/api/webhooks/paystack", {
    method: "POST",
    headers: { "content-type": "application/json", ...headersExtra },
    body: rawBody,
  });
  return handlers.POST({ request: req });
}

describe("Staging Migration Runner Safety Guards (Code-Side Verification)", () => {
  it("hard-blocks production project ref, production hostnames, transaction pooler port 6543, and ref mismatches", () => {
    const prodRef = validateStagingConnection({
      stagingProjectRef: PRODUCTION_PROJECT_REF,
      dbUrl: `postgresql://postgres:secret@db.${PRODUCTION_PROJECT_REF}.supabase.co:5432/postgres`,
    });
    expect(prodRef.ok).toBe(false);
    expect(prodRef.code).toBe("PRODUCTION_REF_BLOCKED");

    const prodHost = validateStagingConnection({
      stagingProjectRef: "stagingref123456",
      dbUrl: `postgresql://postgres.${PRODUCTION_PROJECT_REF}:secret@aws-0-eu-west-1.pooler.supabase.com:5432/postgres`,
    });
    expect(prodHost.ok).toBe(false);
    expect(prodHost.code).toBe("PRODUCTION_HOST_BLOCKED");

    const poolerPort = validateStagingConnection({
      stagingProjectRef: "stagingref123456",
      dbUrl: "postgresql://postgres:secret@db.stagingref123456.supabase.co:6543/postgres",
    });
    expect(poolerPort.ok).toBe(false);
    expect(poolerPort.code).toBe("POOLER_PORT_BLOCKED");

    const mismatch = validateStagingConnection({
      stagingProjectRef: "stagingref123456",
      dbUrl: "postgresql://postgres:secret@db.otherref987654321.supabase.co:5432/postgres",
    });
    expect(mismatch.ok).toBe(false);
    expect(mismatch.code).toBe("STAGING_REF_MISMATCH");

    const valid = validateStagingConnection({
      stagingProjectRef: "stagingref123456",
      dbUrl: "postgresql://postgres:secret@db.stagingref123456.supabase.co:5432/postgres",
    });
    expect(valid.ok).toBe(true);
    expect(valid.port).toBe("5432");
  });

  it("requires explicit --confirm-staging=<ref> authorization before apply and loads 0053 & 0054 journal metadata", () => {
    expect(validateApplyConfirmation(["--apply"], "stagingref123456").ok).toBe(false);
    expect(
      validateApplyConfirmation(["--apply", "--confirm-staging=wrong"], "stagingref123456").ok,
    ).toBe(false);
    expect(
      validateApplyConfirmation(["--apply", "--confirm-staging=stagingref123456"], "stagingref123456")
        .ok,
    ).toBe(true);

    const meta = loadTargetMigrations(process.cwd());
    expect(meta.totalJournalEntries).toBe(56);
    expect(meta.baseEntry?.idx).toBe(52);
    expect(meta.targetEntries.map((m) => m.tag)).toEqual([
      "0053_user_push_tokens",
      "0054_release_sprint_critical_defect_remediations",
    ]);
    for (const m of meta.targetEntries) {
      expect(m.hash).toMatch(/^[a-f0-9]{64}$/);
    }
  });
});

describe("Paystack Webhook Route Handler — Signature, Replay, Amount/Currency & Refund Tests (Code-Side Verification)", () => {
  const ORIGINAL_ENV = { ...process.env };
  const TEST_WEBHOOK_SECRET = "whsec_staging_test_secret_12345";
  const TEST_LEGACY_SECRET = "sk_test_paystack_unit_key";

  beforeEach(() => {
    recordedEvents.clear();
    rpcCalls.length = 0;
    rpcBehavior = {};
    process.env["PAYSTACK_SECRET_KEY"] = TEST_LEGACY_SECRET;
    process.env["PAYSTACK_WEBHOOK_SECRET_CURRENT"] = TEST_WEBHOOK_SECRET;
    process.env["SUPABASE_URL"] = "https://stagingref123456.supabase.co";
    process.env["SUPABASE_SERVICE_ROLE_KEY"] = "srv_test_role_key";
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns 503 when server payment credentials are not configured", async () => {
    delete process.env["PAYSTACK_SECRET_KEY"];
    delete process.env["PAYSTACK_WEBHOOK_SECRET_CURRENT"];
    const res = await invokePaystackWebhook(JSON.stringify({ event: "charge.success" }), {
      "x-paystack-signature": "bad",
    });
    expect(res.status).toBe(503);
  });

  it("rejects invalid signatures and stale (>300s) timestamp replays with 401", async () => {
    const raw = JSON.stringify({
      event: "charge.success",
      data: { id: 101, reference: "dot_ref_1", amount: 300, currency: "USD" },
    });
    const invalidRes = await invokePaystackWebhook(raw, {
      "x-paystack-signature": "0".repeat(128),
    });
    expect(invalidRes.status).toBe(401);

    const staleTs = Math.floor(Date.now() / 1000) - 600;
    const staleRes = await invokePaystackWebhook(raw, {
      "Paystack-Signature": signPaystackModern(raw, TEST_WEBHOOK_SECRET, staleTs),
    });
    expect(staleRes.status).toBe(401);
    expect(rpcCalls).toHaveLength(0);
  });

  it("settles valid signed charge.success once and deduplicates exact replays with 200 without re-crediting", async () => {
    const raw = JSON.stringify({
      event: "charge.success",
      data: { id: 202, reference: "dot_ref_202", amount: 300, currency: "USD" },
    });
    const sigHeader = { "Paystack-Signature": signPaystackModern(raw, TEST_WEBHOOK_SECRET) };

    const first = await invokePaystackWebhook(raw, sigHeader);
    expect(first.status).toBe(200);
    expect(rpcCalls).toHaveLength(1);
    expect(rpcCalls[0]!.fn).toBe("settle_dot_topup_intent");
    expect(rpcCalls[0]!.args).toMatchObject({
      p_provider_reference: "dot_ref_202",
      p_verified_amount_minor: 300,
      p_currency: "USD",
    });

    // Exact replay must deduplicate cleanly without calling settlement RPC again
    const replay = await invokePaystackWebhook(raw, sigHeader);
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as { ok: boolean; deduplicated?: boolean };
    expect(replayBody.deduplicated).toBe(true);
    expect(rpcCalls).toHaveLength(1);
  });

  it("rejects invalid amount or currency with 400 and releases event lock so corrected payload is not permanently blocked", async () => {
    const badCurrencyRaw = JSON.stringify({
      event: "charge.success",
      data: { id: 303, reference: "dot_ref_303", amount: 300, currency: "INVALID" },
    });
    const res1 = await invokePaystackWebhook(badCurrencyRaw, {
      "Paystack-Signature": signPaystackModern(badCurrencyRaw, TEST_WEBHOOK_SECRET),
    });
    expect(res1.status).toBe(400);
    expect(rpcCalls).toHaveLength(0);
    expect(recordedEvents.has("charge.success:303")).toBe(false);

    const badAmountRaw = JSON.stringify({
      event: "charge.success",
      data: { id: 304, reference: "dot_ref_304", amount: -50, currency: "USD" },
    });
    const res2 = await invokePaystackWebhook(badAmountRaw, {
      "x-paystack-signature": signPaystackLegacy(badAmountRaw, TEST_LEGACY_SECRET),
    });
    expect(res2.status).toBe(400);
    expect(rpcCalls).toHaveLength(0);
  });

  it("processes signed refund.processed via reverse_dot_topup_intent and ignores unknown references cleanly", async () => {
    const refundRaw = JSON.stringify({
      event: "refund.processed",
      data: { id: 404, transaction_reference: "dot_ref_202", reason: "Customer refund" },
    });
    const refundRes = await invokePaystackWebhook(refundRaw, {
      "Paystack-Signature": signPaystackModern(refundRaw, TEST_WEBHOOK_SECRET),
    });
    expect(refundRes.status).toBe(200);
    expect(rpcCalls).toHaveLength(2);
    expect(rpcCalls[0]!.fn).toBe("reverse_dot_topup_intent");
    expect(rpcCalls[0]!.args).toMatchObject({
      p_provider_reference: "dot_ref_202",
      p_reason: "Customer refund",
    });
    expect(rpcCalls[1]!.fn).toBe("reverse_affiliate_conversion");
    expect(rpcCalls[1]!.args).toMatchObject({
      p_payment_reference: "dot_ref_202",
      p_reason: "Customer refund",
      p_is_chargeback: false,
    });

    // Unknown reference returns 200 ignored without 500 retry storms
    rpcBehavior["settle_dot_topup_intent"] = { error: { message: "Topup intent not found" } };
    const unknownRaw = JSON.stringify({
      event: "charge.success",
      data: { id: 505, reference: "dot_unknown_505", amount: 300, currency: "USD" },
    });
    const unknownRes = await invokePaystackWebhook(unknownRaw, {
      "x-paystack-signature": signPaystackLegacy(unknownRaw, TEST_LEGACY_SECRET),
    });
    expect(unknownRes.status).toBe(200);
    const unknownBody = (await unknownRes.json()) as { ignored?: string };
    expect(unknownBody.ignored).toBe("unknown_reference");
  });
});
