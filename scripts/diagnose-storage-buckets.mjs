#!/usr/bin/env node
/**
 * PING by DOT — Supabase Storage Buckets & RLS Policy Diagnostic Script
 *
 * Lists all existing Supabase Storage buckets, queries their associated
 * `storage.objects` RLS policies, confirms whether a dedicated `'clips'` bucket
 * exists, and audits the security constraints required for secure video storage.
 *
 * Usage:
 *   node scripts/diagnose-storage-buckets.mjs              # Auto: live DB / HTTP + migration audit
 *   node scripts/diagnose-storage-buckets.mjs --json       # Machine-readable JSON output
 *   node scripts/diagnose-storage-buckets.mjs --apply-clips # Apply Migration 0046 (requires LOVABLE_DB_MIGRATION_URL)
 *
 * Security:
 *   - Never prints raw database URLs, service keys, or API secrets.
 *   - Refuses to apply migrations to any project other than PING (exlttyafomvqfwgzzjrm).
 *   - Refuses to read privileged DB URLs from git-tracked `.env`.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import postgres from "postgres";

const EXPECTED_PROJECT_REF = "exlttyafomvqfwgzzjrm";
const JSON_MODE = process.argv.includes("--json");
const APPLY_CLIPS_MODE = process.argv.includes("--apply-clips");

const REQUIRED_CLIPS_VIDEO_MIMES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
];

function readEnvFile(filePath) {
  const map = {};
  if (!fs.existsSync(filePath)) return map;
  for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;
    map[match[1]] = match[2].replace(/^['"]|['"]$/g, "").trim();
  }
  return map;
}

function loadConfig() {
  const trackedEnv = readEnvFile(path.resolve(process.cwd(), ".env"));
  if (APPLY_CLIPS_MODE && trackedEnv.LOVABLE_DB_MIGRATION_URL) {
    throw new Error(
      "SECURITY BLOCK: LOVABLE_DB_MIGRATION_URL must not be stored in git-tracked '.env'.",
    );
  }

  const localEnv = {
    ...readEnvFile(path.resolve(os.homedir(), ".env")),
    ...readEnvFile(path.resolve(process.cwd(), ".env.local")),
  };

  return {
    supabaseUrl:
      process.env.VITE_SUPABASE_URL ||
      process.env.SUPABASE_URL ||
      localEnv.VITE_SUPABASE_URL ||
      trackedEnv.VITE_SUPABASE_URL ||
      "",
    publishableKey:
      process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      process.env.SUPABASE_PUBLISHABLE_KEY ||
      localEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
      trackedEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
      "",
    serviceRoleKey:
      process.env.SUPABASE_SERVICE_ROLE_KEY || localEnv.SUPABASE_SERVICE_ROLE_KEY || "",
    dbUrl:
      process.env.LOVABLE_DB_MIGRATION_URL ||
      process.env.DATABASE_URL ||
      localEnv.LOVABLE_DB_MIGRATION_URL ||
      localEnv.DATABASE_URL ||
      "",
  };
}

function validatePostgresUrlForPing(rawUrl) {
  const parsed = new URL(rawUrl.trim());
  if (!["postgres:", "postgresql:"].includes(parsed.protocol)) {
    throw new Error("Database URL must use postgres:// or postgresql://.");
  }
  const port = parsed.port || "5432";
  if (APPLY_CLIPS_MODE && port === "6543") {
    throw new Error("Port 6543 (transaction pooler) is blocked for DDL migrations; use port 5432.");
  }
  const refMatch =
    parsed.hostname.match(/^db\.([a-z0-9]{15,25})\.supabase\.co$/i) ||
    decodeURIComponent(parsed.username).match(/^postgres\.([a-z0-9]{15,25})$/i);
  if (APPLY_CLIPS_MODE && refMatch && refMatch[1].toLowerCase() !== EXPECTED_PROJECT_REF) {
    throw new Error(
      `Target project '${refMatch[1]}' does not match expected PING ref '${EXPECTED_PROJECT_REF}'.`,
    );
  }
  return { port };
}

/**
 * Inspects local Drizzle SQL migrations to list all defined storage buckets
 * and their `storage.objects` RLS policies.
 */
function auditLocalMigrations() {
  const migDir = path.resolve(process.cwd(), "drizzle/migrations");
  if (!fs.existsSync(migDir)) {
    return { buckets: [], policies: [], clipsBucketDefined: false };
  }

  const files = fs
    .readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();

  const bucketMap = new Map();
  const policyMap = new Map();

  for (const file of files) {
    const content = fs.readFileSync(path.join(migDir, file), "utf8");

    // Match INSERT INTO storage.buckets (...) VALUES ('id', 'name', public, limit, ARRAY[...])
    const bucketRegex =
      /INSERT\s+INTO\s+storage\.buckets[\s\S]*?VALUES\s*\(\s*'([^']+)'\s*,\s*'([^']+)'\s*,\s*(true|false)\s*,\s*(\d+)\s*,\s*ARRAY\[([\s\S]*?)\]/gi;
    let bMatch;
    while ((bMatch = bucketRegex.exec(content)) !== null) {
      const id = bMatch[1];
      const mimes = Array.from(bMatch[5].matchAll(/'([^']+)'/g)).map((m) => m[1]);
      bucketMap.set(id, {
        id,
        name: bMatch[2],
        public: bMatch[3].toLowerCase() === "true",
        fileSizeLimit: Number(bMatch[4]),
        allowedMimeTypes: mimes,
        definedIn: file,
      });
    }

    // Track DROP POLICY IF EXISTS "..." ON storage.objects
    const dropRegex = /DROP\s+POLICY\s+IF\s+EXISTS\s+"([^"]+)"\s+ON\s+storage\.objects/gi;
    let dMatch;
    while ((dMatch = dropRegex.exec(content)) !== null) {
      policyMap.delete(dMatch[1]);
    }

    // Match CREATE POLICY "..." ON storage.objects FOR <CMD> TO <ROLE> ... ;
    const policyRegex =
      /CREATE\s+POLICY\s+"([^"]+)"\s+ON\s+storage\.objects\s+FOR\s+(SELECT|INSERT|UPDATE|DELETE|ALL)\s+(?:TO\s+([a-z_,\s]+?)\s+)?([\s\S]*?);/gi;
    let pMatch;
    while ((pMatch = policyRegex.exec(content)) !== null) {
      const policyName = pMatch[1];
      const cmd = pMatch[2].toUpperCase();
      const role = (pMatch[3] || "public").trim();
      const body = pMatch[4].replace(/\s+/g, " ").trim();
      const bucketMatch = body.match(/bucket_id\s*=\s*'([^']+)'/i);
      policyMap.set(policyName, {
        policyName,
        bucketId: bucketMatch ? bucketMatch[1] : "unspecified",
        cmd,
        roles: role,
        expression: body.slice(0, 260),
        migration: file,
      });
    }
  }

  const buckets = Array.from(bucketMap.values()).sort((a, b) => a.id.localeCompare(b.id));
  const policies = Array.from(policyMap.values()).sort((a, b) =>
    `${a.bucketId}:${a.cmd}:${a.policyName}`.localeCompare(`${b.bucketId}:${b.cmd}:${b.policyName}`),
  );

  return {
    buckets,
    policies,
    clipsBucketDefined: bucketMap.has("clips"),
  };
}

/**
 * Evaluates security constraints for a Clips video bucket against required standards.
 */
function evaluateClipsConstraints(bucket, policies) {
  const findings = [];
  if (!bucket) {
    return [
      {
        check: "clips_bucket_exists",
        status: "FAIL",
        detail:
          "No dedicated 'clips' bucket exists. Apply Migration 0046 to provision 'clips' with owner-scoped RLS and strict video MIME limits.",
      },
    ];
  }

  const has50MbCap = typeof bucket.fileSizeLimit === "number" && bucket.fileSizeLimit <= 52_428_800;
  findings.push({
    check: "file_size_limit_cap",
    status: has50MbCap ? "PASS" : "WARN",
    detail: `file_size_limit=${bucket.fileSizeLimit ?? "unbounded"} (recommended <= 52,428,800 bytes / 50 MB)`,
  });

  const mimes = bucket.allowedMimeTypes || [];
  const missingVideoMimes = REQUIRED_CLIPS_VIDEO_MIMES.filter((m) => !mimes.includes(m));
  const hasDangerousMime = mimes.some((m) => /html|svg|javascript|script/i.test(m));
  findings.push({
    check: "video_mime_allowlist",
    status:
      mimes.length > 0 && missingVideoMimes.length === 0 && !hasDangerousMime ? "PASS" : "WARN",
    detail:
      mimes.length === 0
        ? "No allowed_mime_types restriction set (allows arbitrary executables/HTML)."
        : missingVideoMimes.length > 0
          ? `Missing video MIME types: ${missingVideoMimes.join(", ")}`
          : hasDangerousMime
            ? "Contains unsafe HTML/SVG/script MIME type."
            : `Strict allowlist (${mimes.length} video/poster MIME types).`,
  });

  const clipsPolicies = policies.filter((p) => p.bucketId === "clips");
  for (const op of ["SELECT", "INSERT", "UPDATE", "DELETE"]) {
    const match = clipsPolicies.find((p) => p.cmd === op || p.cmd === "ALL");
    const ownerScoped = match
      ? /storage\.foldername\s*\(\s*name\s*\)\)\[1\]\s*=\s*\(?\s*select\s+auth\.uid\(\)/i.test(
          match.expression,
        ) || /auth\.uid\(\)::text/i.test(match.expression)
      : false;
    findings.push({
      check: `rls_${op.toLowerCase()}_owner_scoped`,
      status: match && ownerScoped ? "PASS" : "FAIL",
      detail: match
        ? `${match.policyName} (${op}, ownerScoped=${ownerScoped})`
        : `Missing ${op} RLS policy on storage.objects for bucket_id = 'clips'.`,
    });
  }

  return findings;
}

async function queryLivePostgres(dbUrl) {
  validatePostgresUrlForPing(dbUrl);
  const sql = postgres(dbUrl, { max: 1, prepare: false, onnotice: () => {} });
  try {
    if (APPLY_CLIPS_MODE) {
      const mig0046Path = path.resolve(
        process.cwd(),
        "drizzle/migrations/0046_provision_clips_storage_bucket_and_rls.sql",
      );
      const ddl = fs.readFileSync(mig0046Path, "utf8");
      await sql.begin(async (tx) => {
        await tx.unsafe(ddl);
      });
      await sql`NOTIFY pgrst, 'reload schema'`;
    }

    const buckets = await sql`
      SELECT id, name, public, file_size_limit, allowed_mime_types, created_at
      FROM storage.buckets
      ORDER BY id ASC
    `;

    const rawPolicies = await sql`
      SELECT policyname, cmd, roles, qual, with_check
      FROM pg_policies
      WHERE schemaname = 'storage'
        AND tablename = 'objects'
      ORDER BY policyname ASC
    `;

    const normalizedBuckets = buckets.map((b) => ({
      id: b.id,
      name: b.name,
      public: Boolean(b.public),
      fileSizeLimit: b.file_size_limit != null ? Number(b.file_size_limit) : null,
      allowedMimeTypes: Array.isArray(b.allowed_mime_types) ? b.allowed_mime_types : [],
    }));

    const normalizedPolicies = rawPolicies.map((p) => {
      const expr = `${p.qual || ""} ${p.with_check || ""}`.trim();
      const bucketMatch = expr.match(/bucket_id\s*=\s*'([^']+)'/i);
      return {
        policyName: p.policyname,
        bucketId: bucketMatch ? bucketMatch[1] : "unspecified",
        cmd: String(p.cmd || "").toUpperCase(),
        roles: Array.isArray(p.roles) ? p.roles.join(", ") : String(p.roles || ""),
        expression: expr.slice(0, 260),
      };
    });

    return {
      source: "live_postgres",
      appliedMigration0046: APPLY_CLIPS_MODE,
      buckets: normalizedBuckets,
      policies: normalizedPolicies,
      clipsBucketExists: normalizedBuckets.some((b) => b.id === "clips"),
    };
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function queryLiveStorageHttp(cfg) {
  const key = cfg.serviceRoleKey || cfg.publishableKey;
  if (!cfg.supabaseUrl || !key) return null;

  const base = cfg.supabaseUrl.replace(/\/+$/, "");
  const headers = { apikey: key, Accept: "application/json" };
  if (!key.startsWith("sb_")) {
    headers.Authorization = `Bearer ${key}`;
  }

  const listRes = await fetch(`${base}/storage/v1/bucket`, { headers });
  let buckets = [];
  if (listRes.ok) {
    const data = await listRes.json();
    if (Array.isArray(data)) {
      buckets = data.map((b) => ({
        id: b.id,
        name: b.name,
        public: Boolean(b.public),
        fileSizeLimit: b.file_size_limit ?? null,
        allowedMimeTypes: b.allowed_mime_types ?? [],
      }));
    }
  }

  const probePublic = async (bucketId) => {
    const res = await fetch(`${base}/storage/v1/object/public/${bucketId}/__probe__`, {
      headers,
    });
    const text = await res.text();
    const missing = /bucket not found|nosuchbucket/i.test(text);
    return { bucketId, status: res.status, existsPublic: !missing };
  };

  const probes = await Promise.all([probePublic("clips"), probePublic("media")]);
  return {
    source: cfg.serviceRoleKey ? "live_http_service_role" : "live_http_publishable",
    listHttpStatus: listRes.status,
    buckets,
    probes,
    clipsBucketExists:
      buckets.length > 0
        ? buckets.some((b) => b.id === "clips")
        : probes.find((p) => p.bucketId === "clips")?.existsPublic ?? null,
  };
}

async function main() {
  const cfg = loadConfig();
  const migrationAudit = auditLocalMigrations();

  let livePostgres = null;
  let liveHttp = null;
  const warnings = [];

  if (cfg.dbUrl) {
    try {
      livePostgres = await queryLivePostgres(cfg.dbUrl);
    } catch (err) {
      warnings.push(`Live PostgreSQL query failed: ${err instanceof Error ? err.message : err}`);
    }
  } else if (APPLY_CLIPS_MODE) {
    throw new Error("BLOCKED: LOVABLE_DB_MIGRATION_URL or DATABASE_URL is required for --apply-clips.");
  } else {
    warnings.push(
      "No LOVABLE_DB_MIGRATION_URL / DATABASE_URL in environment; live pg_policies query skipped (run with DB URL or in Supabase SQL Editor).",
    );
  }

  if (!livePostgres && cfg.supabaseUrl && (cfg.serviceRoleKey || cfg.publishableKey)) {
    try {
      liveHttp = await queryLiveStorageHttp(cfg);
    } catch (err) {
      warnings.push(`Live Storage HTTP check failed: ${err instanceof Error ? err.message : err}`);
    }
  }

  const activeBuckets = livePostgres ? livePostgres.buckets : migrationAudit.buckets;
  const activePolicies = livePostgres ? livePostgres.policies : migrationAudit.policies;
  const clipsBucket = activeBuckets.find((b) => b.id === "clips") || null;
  const clipsConstraints = evaluateClipsConstraints(clipsBucket, activePolicies);

  const report = {
    timestamp: new Date().toISOString(),
    mode: livePostgres ? "live_postgres" : liveHttp ? liveHttp.source : "local_migration_audit",
    clipsBucketExistsLive: livePostgres
      ? livePostgres.clipsBucketExists
      : liveHttp
        ? liveHttp.clipsBucketExists
        : null,
    clipsBucketDefinedInMigrations: migrationAudit.clipsBucketDefined,
    buckets: activeBuckets,
    rlsPoliciesByBucket: activePolicies.reduce((acc, p) => {
      acc[p.bucketId] = acc[p.bucketId] || [];
      acc[p.bucketId].push(p);
      return acc;
    }, {}),
    clipsSecurityAudit: clipsConstraints,
    warnings,
  };

  if (JSON_MODE) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log("=== PING Supabase Storage Buckets & RLS Diagnostic ===");
  console.log(`Source mode : ${report.mode}`);
  console.log(
    `'clips' bucket (live DB)    : ${report.clipsBucketExistsLive === null ? "NOT QUERIED (no DB creds in shell)" : report.clipsBucketExistsLive ? "EXISTS" : "MISSING"}`,
  );
  console.log(
    `'clips' bucket (migrations) : ${report.clipsBucketDefinedInMigrations ? "DEFINED (Migration 0046)" : "MISSING"}`,
  );

  console.log(`\nStorage Buckets (${report.buckets.length}):`);
  for (const b of report.buckets) {
    const mb = b.fileSizeLimit ? `${(b.fileSizeLimit / (1024 * 1024)).toFixed(0)} MB` : "unlimited";
    console.log(
      `  - ${b.id.padEnd(18)} | ${b.public ? "public " : "private"} | cap=${mb.padEnd(6)} | mimes=${(b.allowedMimeTypes || []).length}`,
    );
  }

  console.log("\nRLS Policies on storage.objects:");
  for (const [bucketId, policies] of Object.entries(report.rlsPoliciesByBucket)) {
    console.log(`  [${bucketId}] (${policies.length} policies)`);
    for (const p of policies) {
      console.log(`    - ${p.cmd.padEnd(6)} | ${p.policyName} (roles: ${p.roles})`);
    }
  }

  console.log("\nClips Video Storage Security Constraints Audit:");
  for (const item of report.clipsSecurityAudit) {
    console.log(`  [${item.status}] ${item.check}: ${item.detail}`);
  }

  if (warnings.length > 0) {
    console.log("\nNotes / Warnings:");
    for (const w of warnings) {
      console.log(`  ! ${w}`);
    }
  }
}

main().catch((err) => {
  console.error("Storage diagnostic failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
