// @vitest-environment node
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const ROOT = path.resolve(__dirname, "../..");
const MIGRATIONS = path.join(ROOT, "drizzle", "migrations");

const ACTIVE_AUTHOR = "10000000-0000-4000-8000-000000000001";
const COMMENT_AUTHOR = "10000000-0000-4000-8000-000000000002";
const INACTIVE_USER = "10000000-0000-4000-8000-000000000003";
const HIDDEN_AUTHOR = "10000000-0000-4000-8000-000000000004";
const FOLLOWER_WITHOUT_PING = "10000000-0000-4000-8000-000000000005";

const PUBLIC_PING = "20000000-0000-4000-8000-000000000001";
const HIDDEN_PING = "20000000-0000-4000-8000-000000000002";
const PUBLIC_COMMENT = "30000000-0000-4000-8000-000000000001";
const HIDDEN_PARENT_COMMENT = "30000000-0000-4000-8000-000000000002";

describe("social visibility policies (PostgreSQL RLS)", () => {
  let db: PGlite | null = null;

  async function selectAs(userId: string | null, query: string): Promise<string[]> {
    const database = db;
    if (!database) throw new Error("RLS test database is not initialized.");

    await database.exec("BEGIN;");
    try {
      if (userId === null) {
        await database.exec("SET LOCAL ROLE anon;");
        await database.query("SELECT set_config('request.jwt.claim.sub', '', true)");
        await database.query("SELECT set_config('request.jwt.claim.role', 'anon', true)");
      } else {
        await database.exec("SET LOCAL ROLE authenticated;");
        await database.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [userId]);
        await database.query("SELECT set_config('request.jwt.claim.role', 'authenticated', true)");
      }

      const result = await database.query<{ value: string }>(query);
      await database.exec("COMMIT;");
      return result.rows.map((row) => row.value);
    } catch (error) {
      await database.exec("ROLLBACK;").catch(() => undefined);
      throw error;
    }
  }

  beforeAll(async () => {
    db = await PGlite.create();
    await db.exec(`
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE SCHEMA auth;
      GRANT USAGE ON SCHEMA public, auth TO anon, authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $$
        SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
      $$;
      GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated;

      CREATE TABLE public.profiles (id uuid PRIMARY KEY);
      CREATE TABLE public.pings (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL,
        hidden_at timestamptz
      );
      CREATE TABLE public.comments (
        id uuid PRIMARY KEY,
        ping_id uuid NOT NULL,
        user_id uuid NOT NULL,
        hidden_at timestamptz,
        deleted_at timestamptz
      );
      CREATE TABLE public.likes (user_id uuid NOT NULL, ping_id uuid NOT NULL);
      CREATE TABLE public.comment_likes (user_id uuid NOT NULL, comment_id uuid NOT NULL);
      CREATE TABLE public.follows (follower_id uuid NOT NULL, following_id uuid NOT NULL);

      ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.pings ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.comment_likes ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.follows ENABLE ROW LEVEL SECURITY;

      CREATE POLICY "Visible Pings" ON public.pings FOR SELECT TO anon, authenticated
        USING (hidden_at IS NULL);
      CREATE POLICY "Visible comments" ON public.comments FOR SELECT TO anon, authenticated
        USING (
          hidden_at IS NULL
          AND deleted_at IS NULL
          AND EXISTS (
            SELECT 1 FROM public.pings p
            WHERE p.id = comments.ping_id AND p.hidden_at IS NULL
          )
        );
      GRANT SELECT ON public.profiles, public.pings, public.comments,
        public.likes, public.comment_likes, public.follows TO anon, authenticated;
    `);

    for (const tag of [
      "0046_restrict_public_social_rows",
      "0047_allow_public_interaction_profiles",
    ]) {
      const sql = fs.readFileSync(path.join(MIGRATIONS, `${tag}.sql`), "utf8");
      await db.exec(sql);
    }

    await db.exec(`
      INSERT INTO public.profiles (id) VALUES
        ('${ACTIVE_AUTHOR}'),
        ('${COMMENT_AUTHOR}'),
        ('${INACTIVE_USER}'),
        ('${HIDDEN_AUTHOR}'),
        ('${FOLLOWER_WITHOUT_PING}');

      INSERT INTO public.pings (id, user_id, hidden_at) VALUES
        ('${PUBLIC_PING}', '${ACTIVE_AUTHOR}', NULL),
        ('${HIDDEN_PING}', '${HIDDEN_AUTHOR}', now());

      INSERT INTO public.comments (id, ping_id, user_id, hidden_at, deleted_at) VALUES
        ('${PUBLIC_COMMENT}', '${PUBLIC_PING}', '${COMMENT_AUTHOR}', NULL, NULL),
        ('${HIDDEN_PARENT_COMMENT}', '${HIDDEN_PING}', '${HIDDEN_AUTHOR}', NULL, NULL);

      INSERT INTO public.likes (user_id, ping_id) VALUES
        ('${COMMENT_AUTHOR}', '${PUBLIC_PING}'),
        ('${INACTIVE_USER}', '${HIDDEN_PING}');

      INSERT INTO public.comment_likes (user_id, comment_id) VALUES
        ('${INACTIVE_USER}', '${PUBLIC_COMMENT}'),
        ('${HIDDEN_AUTHOR}', '${HIDDEN_PARENT_COMMENT}');

      INSERT INTO public.follows (follower_id, following_id) VALUES
        ('${ACTIVE_AUTHOR}', '${FOLLOWER_WITHOUT_PING}'),
        ('${INACTIVE_USER}', '${HIDDEN_AUTHOR}');
    `);
  });

  afterAll(async () => {
    await db?.close();
  });

  it("shows profiles for public activity and hides inactive profiles", async () => {
    const anonymousProfiles = await selectAs(
      null,
      "SELECT id::text AS value FROM public.profiles ORDER BY id",
    );
    const ownProfile = await selectAs(
      INACTIVE_USER,
      "SELECT id::text AS value FROM public.profiles ORDER BY id",
    );

    expect(anonymousProfiles).toEqual([ACTIVE_AUTHOR, COMMENT_AUTHOR, FOLLOWER_WITHOUT_PING]);
    expect(ownProfile).toContain(INACTIVE_USER);
    expect(anonymousProfiles).not.toContain(HIDDEN_AUTHOR);
  });

  it("shows likes only for visible Pings or to their owner", async () => {
    const anonymousLikes = await selectAs(
      null,
      "SELECT ping_id::text AS value FROM public.likes ORDER BY ping_id",
    );
    const ownerLikes = await selectAs(
      INACTIVE_USER,
      "SELECT ping_id::text AS value FROM public.likes ORDER BY ping_id",
    );

    expect(anonymousLikes).toEqual([PUBLIC_PING]);
    expect(ownerLikes).toEqual([PUBLIC_PING, HIDDEN_PING]);
  });

  it("shows comment likes only for visible replies or to their owner", async () => {
    const anonymousLikes = await selectAs(
      null,
      "SELECT comment_id::text AS value FROM public.comment_likes ORDER BY comment_id",
    );
    const ownerLikes = await selectAs(
      HIDDEN_AUTHOR,
      "SELECT comment_id::text AS value FROM public.comment_likes ORDER BY comment_id",
    );

    expect(anonymousLikes).toEqual([PUBLIC_COMMENT]);
    expect(ownerLikes).toEqual([PUBLIC_COMMENT, HIDDEN_PARENT_COMMENT]);
  });

  it("limits public follow rows to relationships involving visible Pings", async () => {
    const anonymousFollows = await selectAs(
      null,
      "SELECT follower_id::text || ':' || following_id::text AS value FROM public.follows ORDER BY value",
    );
    const ownerFollows = await selectAs(
      INACTIVE_USER,
      "SELECT follower_id::text || ':' || following_id::text AS value FROM public.follows ORDER BY value",
    );

    expect(anonymousFollows).toEqual([`${ACTIVE_AUTHOR}:${FOLLOWER_WITHOUT_PING}`]);
    expect(ownerFollows).toEqual([
      `${ACTIVE_AUTHOR}:${FOLLOWER_WITHOUT_PING}`,
      `${INACTIVE_USER}:${HIDDEN_AUTHOR}`,
    ]);
  });
});
