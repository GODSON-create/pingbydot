import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyGoogleAuthorizeProbe,
  diagnoseSupabaseAuthConfig,
  inspectSupabaseStorageBuckets,
  parseGoTrueAuthSettings,
  RECOMMENDED_CLIPS_BUCKET_CONSTRAINTS,
  redactAuthConfigSecrets,
  STORAGE_BUCKET_RLS_CATALOG,
  validateSupabaseDiagnosticUrl,
} from "../src/lib/debug-auth";

test("validateSupabaseDiagnosticUrl allows HTTPS Supabase URLs and blocks private/metadata IPs", () => {
  assert.equal(
    validateSupabaseDiagnosticUrl("https://exlttyafomvqfwgzzjrm.supabase.co/"),
    "https://exlttyafomvqfwgzzjrm.supabase.co",
  );
  assert.equal(validateSupabaseDiagnosticUrl("http://localhost:54321"), "http://localhost:54321");
  assert.equal(validateSupabaseDiagnosticUrl("http://exlttyafomvqfwgzzjrm.supabase.co"), null);
  assert.equal(validateSupabaseDiagnosticUrl("https://169.254.169.254/latest/meta-data"), null);
  assert.equal(validateSupabaseDiagnosticUrl("https://10.0.0.5"), null);
  assert.equal(validateSupabaseDiagnosticUrl("https://192.168.1.10"), null);
  assert.equal(validateSupabaseDiagnosticUrl("javascript:alert(1)"), null);
});

test("parseGoTrueAuthSettings extracts external provider flags and auth booleans", () => {
  const parsed = parseGoTrueAuthSettings({
    disable_signup: false,
    mailer_autoconfirm: false,
    phone_autoconfirm: false,
    saml_enabled: false,
    external: {
      email: true,
      google: true,
      apple: false,
      github: false,
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.disableSignup, false);
  assert.equal(parsed.externalProviders["google"], true);
  assert.equal(parsed.externalProviders["email"], true);
  assert.equal(parsed.externalProviders["apple"], false);
});

test("classifyGoogleAuthorizeProbe detects missing OAuth secret, disabled provider, and valid redirect", () => {
  const missingSecret = classifyGoogleAuthorizeProbe(
    400,
    null,
    JSON.stringify({
      code: 400,
      error_code: "validation_failed",
      msg: "Unsupported provider: missing OAuth secret",
    }),
  );
  assert.equal(missingSecret.missingOAuthSecret, true);
  assert.equal(missingSecret.providerDisabled, false);
  assert.equal(missingSecret.okRedirectToGoogle, false);

  const disabled = classifyGoogleAuthorizeProbe(
    400,
    null,
    JSON.stringify({
      code: 400,
      error_code: "validation_failed",
      msg: "Unsupported provider: provider is not enabled",
    }),
  );
  assert.equal(disabled.providerDisabled, true);
  assert.equal(disabled.missingOAuthSecret, false);

  const configured = classifyGoogleAuthorizeProbe(
    302,
    "https://accounts.google.com/o/oauth2/v2/auth?client_id=abc&redirect_uri=https%3A%2F%2Fexample.supabase.co%2Fauth%2Fv1%2Fcallback",
    "",
  );
  assert.equal(configured.okRedirectToGoogle, true);
  assert.equal(configured.redirectHost, "accounts.google.com");
  assert.equal(configured.missingOAuthSecret, false);
});

test("redactAuthConfigSecrets reports only booleans and never leaks raw secret values", () => {
  const rawSecret = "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-99999";
  const redacted = redactAuthConfigSecrets({
    external_google_enabled: true,
    external_google_client_id: "12345.apps.googleusercontent.com",
    external_google_secret: rawSecret,
    external_github_enabled: false,
    external_github_client_id: "",
    external_github_secret: "",
  });

  const serialized = JSON.stringify(redacted);
  assert.equal(serialized.includes(rawSecret), false);
  assert.equal(serialized.includes("12345.apps.googleusercontent.com"), false);

  const google = redacted.find((r) => r.provider === "google");
  assert.deepEqual(google, {
    provider: "google",
    enabledInSettings: true,
    clientIdConfigured: true,
    secretConfigured: true,
    source: "management_api",
  });

  const github = redacted.find((r) => r.provider === "github");
  assert.equal(github?.secretConfigured, false);
  assert.equal(github?.clientIdConfigured, false);
});

test("diagnoseSupabaseAuthConfig identifies missing Google OAuth secret and rejects privileged keys", async () => {
  const mockedFetch: typeof fetch = async (input) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.endsWith("/auth/v1/settings")) {
      return new Response(
        JSON.stringify({
          disable_signup: false,
          external: { email: true, google: true },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (url.includes("/auth/v1/authorize?provider=google")) {
      return new Response(
        JSON.stringify({
          error_code: "validation_failed",
          msg: "Unsupported provider: missing OAuth secret",
        }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response("Not Found", { status: 404 });
  };

  const report = await diagnoseSupabaseAuthConfig({
    supabaseUrl: "https://exlttyafomvqfwgzzjrm.supabase.co",
    publishableKey: "sb_publishable_demo_key",
    fetchImpl: mockedFetch,
    silent: true,
  });

  assert.equal(report.projectRef, "exlttyafomvqfwgzzjrm");
  assert.equal(report.googleStatus, "missing_oauth_secret");
  assert.equal(report.providerSecrets[0]?.secretConfigured, false);
  assert.ok(report.remediation.length >= 2);

  // Refuses privileged key passed as publishableKey
  const blocked = await diagnoseSupabaseAuthConfig({
    supabaseUrl: "https://exlttyafomvqfwgzzjrm.supabase.co",
    publishableKey: "sb_secret_should_never_be_allowed",
    fetchImpl: mockedFetch,
    silent: true,
  });
  assert.equal(blocked.googleStatus, "misconfigured_env");
});

test("inspectSupabaseStorageBuckets audits existing buckets, confirms Migration 0046 clips bucket, and lists constraints", async () => {
  const mockedFetch: typeof fetch = async () =>
    new Response(
      JSON.stringify([
        {
          id: "media",
          name: "media",
          public: true,
          file_size_limit: 52428800,
          allowed_mime_types: ["video/mp4", "video/webm"],
        },
        {
          id: "dm-attachments",
          name: "dm-attachments",
          public: false,
          file_size_limit: 52428800,
          allowed_mime_types: ["image/jpeg"],
        },
      ]),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );

  const report = await inspectSupabaseStorageBuckets({
    supabaseUrl: "https://exlttyafomvqfwgzzjrm.supabase.co",
    publishableKey: "sb_publishable_demo_key",
    serviceRoleKey: "sb_secret_test_only_mock",
    fetchImpl: mockedFetch,
    silent: true,
  });

  // Live mock did not include 'clips', while local migrations now provision 'clips' (0046)
  assert.equal(report.clipsBucketExistsLive, false);
  assert.equal(report.clipsBucketDefinedInMigrations, true);
  assert.equal(report.activeClipsStorageBucket, "clips");
  assert.equal(report.legacyFallbackBucket, "media");
  assert.deepEqual(
    STORAGE_BUCKET_RLS_CATALOG.map((b) => b.id),
    ["clips", "media", "dm-attachments", "hub-attachments", "private-moments"],
  );
  assert.ok(RECOMMENDED_CLIPS_BUCKET_CONSTRAINTS.length >= 5);
});
