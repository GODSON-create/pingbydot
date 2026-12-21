import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  LIVE_ABANDONED_TIMEOUT_SECONDS,
  LIVE_HOST_TOKEN_TTL_SECONDS,
  LIVE_VIEWER_TOKEN_TTL_SECONDS,
  canTransitionLiveStatus,
  createLiveStreamSchema,
  liveHeartbeatSchema,
  moderateCommentSchema,
  participantActionSchema,
  transitionLiveStreamSchema,
  type LiveStream,
  type LiveStreamParticipant,
  type LiveStreamRole,
  type LiveStreamStatus,
} from "./types";
import {
  LiveProviderNotConfiguredError,
  createLiveKitProviderAdapter,
  type LiveStreamProviderAdapter,
} from "./provider.server";

export interface LiveAuthContext {
  userId: string;
  username: string;
  displayName: string | null;
}

export interface LiveServerDeps {
  getServiceSupabase?: () => SupabaseClient;
  authenticateRequest?: (request: Request) => Promise<LiveAuthContext | null>;
  provider?: LiveStreamProviderAdapter;
  getEnv?: () => Record<string, string | undefined>;
}

const STREAM_SELECT =
  "id, host_id, hub_id, title, description, cover_image_url, visibility, status, provider, room_name, announcement_ping_id, allow_comments, allow_cohosts, scheduled_at, started_at, ended_at, last_host_heartbeat_at, ended_reason, viewer_count, peak_viewer_count, created_at, updated_at";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function getEnvMap(deps?: LiveServerDeps): Record<string, string | undefined> {
  return deps?.getEnv ? deps.getEnv() : typeof process !== "undefined" ? process.env : {};
}

export function resolveLiveSupabaseUrl(
  env: Record<string, string | undefined>,
): string | undefined {
  return env["SUPABASE_URL"]?.trim() || env["VITE_SUPABASE_URL"]?.trim() || undefined;
}

function getSafeSupabaseHost(deps?: LiveServerDeps): string {
  try {
    const raw = resolveLiveSupabaseUrl(getEnvMap(deps));
    return raw ? new URL(raw).hostname : "missing";
  } catch {
    return "invalid-url";
  }
}

function sanitizeDiagnosticMessage(raw: string): string {
  return raw
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[REDACTED_JWT]")
    .replace(/(sbp|sb_secret|sk_live|sk_test)_[A-Za-z0-9_-]+/gi, "[REDACTED_KEY]")
    .slice(0, 240);
}

function extractSafeDbError(err: unknown): { code: string | null; message: string } {
  if (err instanceof Error) {
    return {
      code: typeof (err as { code?: unknown }).code === "string" ? (err as { code: string }).code : null,
      message: sanitizeDiagnosticMessage(err.message),
    };
  }
  if (err && typeof err === "object") {
    const rec = err as { code?: unknown; message?: unknown };
    return {
      code: typeof rec.code === "string" ? rec.code : null,
      message: sanitizeDiagnosticMessage(
        typeof rec.message === "string" ? rec.message : "Database error",
      ),
    };
  }
  return { code: null, message: "Unknown database error" };
}

function defaultServiceSupabase(deps?: LiveServerDeps): SupabaseClient {
  if (deps?.getServiceSupabase) return deps.getServiceSupabase();
  const env = getEnvMap(deps);
  const url = resolveLiveSupabaseUrl(env);
  const serviceKey = env["SUPABASE_SERVICE_ROLE_KEY"];
  if (!url || !serviceKey) {
    throw new Error("Server database credentials are not configured (SUPABASE_SERVICE_ROLE_KEY).");
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function defaultAuthenticate(
  request: Request,
  deps?: LiveServerDeps,
): Promise<LiveAuthContext | null> {
  if (deps?.authenticateRequest) return deps.authenticateRequest(request);
  const authHeader = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  const accessToken = match?.[1]?.trim();
  if (!accessToken) return null;

  const env = getEnvMap(deps);
  const url = resolveLiveSupabaseUrl(env);
  const anonKey =
    env["VITE_SUPABASE_PUBLISHABLE_KEY"] ??
    env["VITE_SUPABASE_ANON_KEY"] ??
    env["SUPABASE_ANON_KEY"];
  if (!url || !anonKey) return null;

  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });
  const { data, error } = await client.auth.getUser(accessToken);
  if (error || !data.user) return null;

  const { data: profile } = await client
    .from("profiles")
    .select("username, display_name")
    .eq("id", data.user.id)
    .maybeSingle();

  return {
    userId: data.user.id,
    username: (profile as { username?: string } | null)?.username ?? data.user.id.slice(0, 8),
    displayName: (profile as { display_name?: string | null } | null)?.display_name ?? null,
  };
}

function getProvider(deps?: LiveServerDeps): LiveStreamProviderAdapter {
  return deps?.provider ?? createLiveKitProviderAdapter(getEnvMap(deps));
}

function buildRoomName(streamId: string): string {
  return `ping-live-${streamId}`;
}

async function loadStream(db: SupabaseClient, streamId: string): Promise<LiveStream | null> {
  const { data, error } = await db
    .from("live_streams")
    .select(STREAM_SELECT)
    .eq("id", streamId)
    .maybeSingle();
  if (error) throw error;
  return (data as LiveStream | null) ?? null;
}

async function checkIsAdmin(db: SupabaseClient, userId: string): Promise<boolean> {
  const { data } = await db
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "owner", "super_admin"])
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

async function checkIsBlocked(
  db: SupabaseClient,
  userA: string,
  userB: string,
): Promise<boolean> {
  const { data } = await db
    .from("blocks")
    .select("blocker_id")
    .or(
      `and(blocker_id.eq.${userA},blocked_id.eq.${userB}),and(blocker_id.eq.${userB},blocked_id.eq.${userA})`,
    )
    .limit(1);
  return Array.isArray(data) && data.length > 0;
}

async function checkCanViewStream(
  db: SupabaseClient,
  stream: LiveStream,
  viewerId: string | null,
): Promise<{ allowed: boolean; reason?: string; participant?: LiveStreamParticipant | null }> {
  if (viewerId && viewerId === stream.host_id) {
    return { allowed: true };
  }

  let participant: LiveStreamParticipant | null = null;
  if (viewerId) {
    if (await checkIsBlocked(db, stream.host_id, viewerId)) {
      return { allowed: false, reason: "Access denied due to account block settings." };
    }
    const { data: partRow } = await db
      .from("live_stream_participants")
      .select("*")
      .eq("stream_id", stream.id)
      .eq("user_id", viewerId)
      .maybeSingle();
    participant = (partRow as LiveStreamParticipant | null) ?? null;
    if (participant && (participant.state === "banned" || participant.state === "removed")) {
      return { allowed: false, reason: "You have been removed from this live stream." };
    }
  }

  if (stream.visibility === "public") {
    return { allowed: true, participant };
  }

  if (!viewerId) {
    return { allowed: false, reason: "Sign in to access this stream." };
  }

  if (stream.visibility === "followers") {
    const { data: followRow } = await db
      .from("follows")
      .select("follower_id")
      .eq("follower_id", viewerId)
      .eq("following_id", stream.host_id)
      .maybeSingle();
    return followRow
      ? { allowed: true, participant }
      : { allowed: false, reason: "Only followers of this host can watch this stream." };
  }

  if (stream.visibility === "hub") {
    if (!stream.hub_id) return { allowed: false, reason: "Hub stream configuration invalid." };
    const { data: member } = await db
      .from("hub_members")
      .select("user_id")
      .eq("hub_id", stream.hub_id)
      .eq("user_id", viewerId)
      .maybeSingle();
    return member
      ? { allowed: true, participant }
      : { allowed: false, reason: "Join the Hub to access this stream." };
  }

  if (stream.visibility === "private") {
    if (participant && ["invited", "joined", "left"].includes(participant.state)) {
      return { allowed: true, participant };
    }
    return { allowed: false, reason: "This live stream is private." };
  }

  return { allowed: false, reason: "Stream is not accessible." };
}

export async function handleLiveStatusRequest(deps?: LiveServerDeps): Promise<Response> {
  const provider = getProvider(deps);
  return json(provider.getStatus(), 200);
}

export async function handleListLiveStreamsRequest(
  request: Request,
  deps?: LiveServerDeps,
): Promise<Response> {
  const host = getSafeSupabaseHost(deps);
  try {
    const db = defaultServiceSupabase(deps);
    const auth = await defaultAuthenticate(request, deps);

    // Opportunistically clean up abandoned streams (safe no-op if none)
    const { error: cleanupError } = await db.rpc("cleanup_abandoned_live_streams", {
      p_idle_seconds: LIVE_ABANDONED_TIMEOUT_SECONDS,
    });
    if (cleanupError) {
      const safe = extractSafeDbError(cleanupError);
      console.error("[api/live/streams]", {
        operation: "rpc:cleanup_abandoned_live_streams",
        host,
        code: safe.code,
        message: safe.message,
      });
    }

    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status");
    const includeEnded = statusParam === "ended" || statusParam === "all";

    let query = db
      .from("live_streams")
      .select(STREAM_SELECT)
      .order("started_at", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(50);

    if (!includeEnded) {
      query = query.in("status", ["preparing", "live", "idle"]);
    }

    const { data, error } = await query;
    if (error) {
      const safe = extractSafeDbError(error);
      console.error("[api/live/streams]", {
        operation: "select:live_streams",
        host,
        code: safe.code,
        message: safe.message,
      });
      return json({ error: "Could not load live streams." }, 500);
    }

    const rows = (data ?? []) as LiveStream[];
    const visible: LiveStream[] = [];
    for (const row of rows) {
      if (row.status === "idle" && row.host_id !== auth?.userId) continue;
      const access = await checkCanViewStream(db, row, auth?.userId ?? null);
      if (access.allowed) visible.push(row);
    }

    return json({ streams: visible }, 200);
  } catch (err) {
    const safe = extractSafeDbError(err);
    console.error("[api/live/streams]", {
      operation: "handleListLiveStreamsRequest",
      host,
      code: safe.code,
      message: safe.message,
    });
    return json({ error: "Could not load live streams." }, 500);
  }
}

export async function handleCreateLiveStreamRequest(
  request: Request,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required." }, 401);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const parsed = createLiveStreamSchema.safeParse(rawBody);
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Invalid stream payload." }, 400);
  }

  try {
    const db = defaultServiceSupabase(deps);
    const input = parsed.data;

    if (input.visibility === "hub" && input.hubId) {
      const { data: member } = await db
        .from("hub_members")
        .select("user_id")
        .eq("hub_id", input.hubId)
        .eq("user_id", auth.userId)
        .maybeSingle();
      if (!member) {
        return json({ error: "You must be a member of the selected Hub to host a Hub stream." }, 403);
      }
    }

    const streamId = crypto.randomUUID();
    const roomName = buildRoomName(streamId);

    const { data: created, error } = await db
      .from("live_streams")
      .insert({
        id: streamId,
        host_id: auth.userId,
        hub_id: input.visibility === "hub" ? input.hubId ?? null : null,
        title: input.title,
        description: input.description ?? "",
        cover_image_url: input.coverImageUrl ?? null,
        visibility: input.visibility,
        status: "idle",
        provider: "livekit",
        room_name: roomName,
        announcement_ping_id: input.announcementPingId ?? null,
        allow_comments: input.allowComments,
        allow_cohosts: input.allowCohosts,
        scheduled_at: input.scheduledAt ?? null,
        last_host_heartbeat_at: new Date().toISOString(),
      })
      .select(STREAM_SELECT)
      .single();

    if (error || !created) throw error ?? new Error("Could not create stream.");

    await db.from("live_stream_participants").upsert(
      {
        stream_id: streamId,
        user_id: auth.userId,
        role: "host",
        state: "joined",
        can_publish: true,
        joined_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "stream_id,user_id" },
    );

    const providerStatus = getProvider(deps).getStatus();
    return json({ stream: created, providerStatus }, 201);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Could not create live stream." },
      500,
    );
  }
}

export async function handleGetLiveStreamRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  try {
    const db = defaultServiceSupabase(deps);
    const auth = await defaultAuthenticate(request, deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);

    const access = await checkCanViewStream(db, stream, auth?.userId ?? null);
    if (!access.allowed) return json({ error: access.reason ?? "Forbidden." }, 403);

    const { data: hostProfile } = await db
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .eq("id", stream.host_id)
      .maybeSingle();

    const isHostOrMod =
      auth?.userId === stream.host_id ||
      access.participant?.role === "moderator" ||
      access.participant?.role === "host";

    let participants: LiveStreamParticipant[] = [];
    if (isHostOrMod) {
      const { data: partRows } = await db
        .from("live_stream_participants")
        .select("*")
        .eq("stream_id", streamId)
        .order("role", { ascending: true })
        .order("updated_at", { ascending: false });
      participants = (partRows ?? []) as LiveStreamParticipant[];
    } else if (access.participant) {
      participants = [access.participant];
    }

    return json(
      {
        stream: { ...stream, host: hostProfile ?? null },
        viewerRole: auth?.userId === stream.host_id ? "host" : access.participant?.role ?? "viewer",
        viewerCanPublish:
          auth?.userId === stream.host_id ||
          Boolean(access.participant?.can_publish && access.participant.role === "cohost"),
        participants,
        providerStatus: getProvider(deps).getStatus(),
      },
      200,
    );
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Could not load live stream." },
      500,
    );
  }
}

export async function handleTransitionLiveStreamRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required." }, 401);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const parsed = transitionLiveStreamSchema.safeParse(rawBody);
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Invalid transition payload." }, 400);
  }

  try {
    const db = defaultServiceSupabase(deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);

    const isAdmin = await checkIsAdmin(db, auth.userId);
    if (stream.host_id !== auth.userId && !isAdmin) {
      return json({ error: "Only the stream host can change broadcast state." }, 403);
    }

    const nextStatus: LiveStreamStatus = parsed.data.status;
    if (!canTransitionLiveStatus(stream.status, nextStatus)) {
      return json(
        { error: `Invalid stream lifecycle transition: ${stream.status} → ${nextStatus}.` },
        409,
      );
    }

    const provider = getProvider(deps);

    if (nextStatus === "preparing" || nextStatus === "live") {
      try {
        await provider.ensureRoom({
          roomName: stream.room_name,
          emptyTimeoutSeconds: 300,
          metadata: JSON.stringify({ streamId: stream.id, hostId: stream.host_id }),
        });
      } catch (err) {
        if (err instanceof LiveProviderNotConfiguredError) {
          return json(
            {
              error: err.message,
              code: "LIVE_PROVIDER_NOT_CONFIGURED",
              missingEnv: err.missingEnv,
            },
            503,
          );
        }
        throw err;
      }
    }

    const nowIso = new Date().toISOString();
    const patch: Record<string, unknown> = {
      status: nextStatus,
      updated_at: nowIso,
    };

    if (nextStatus === "preparing" || nextStatus === "live") {
      patch["last_host_heartbeat_at"] = nowIso;
    }
    if (nextStatus === "live" && !stream.started_at) {
      patch["started_at"] = nowIso;
    }
    if (nextStatus === "ended") {
      patch["ended_at"] = nowIso;
      patch["ended_reason"] =
        parsed.data.endedReason ?? (isAdmin && stream.host_id !== auth.userId ? "moderation" : "host_ended");
      patch["viewer_count"] = 0;
      if (provider.getStatus().configured) {
        await provider.endRoom(stream.room_name).catch(() => {});
      }
      await db.from("live_stream_viewer_buckets").delete().eq("stream_id", stream.id);
    }

    const { data: updated, error } = await db
      .from("live_streams")
      .update(patch)
      .eq("id", stream.id)
      .select(STREAM_SELECT)
      .single();

    if (error || !updated) throw error ?? new Error("Could not update stream status.");

    return json({ stream: updated }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Could not transition stream status." },
      500,
    );
  }
}

export async function handleMintLiveTokenRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required to join live streams." }, 401);

  try {
    const db = defaultServiceSupabase(deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);

    if (stream.status === "ended" || stream.status === "ending") {
      return json({ error: "This live stream has ended." }, 410);
    }

    const access = await checkCanViewStream(db, stream, auth.userId);
    if (!access.allowed) {
      return json({ error: access.reason ?? "You are not authorized to join this stream." }, 403);
    }

    const isHost = stream.host_id === auth.userId;
    const isCohost =
      !isHost &&
      access.participant?.role === "cohost" &&
      access.participant.state !== "banned" &&
      access.participant.state !== "removed" &&
      Boolean(access.participant.can_publish);
    const isModerator = !isHost && access.participant?.role === "moderator";

    const role: LiveStreamRole = isHost
      ? "host"
      : isCohost
        ? "cohost"
        : isModerator
          ? "moderator"
          : "viewer";
    const canPublish = isHost || isCohost;

    // Non-hosts cannot mint live credentials before the host enters preparing/live
    if (!isHost && stream.status === "idle") {
      return json({ error: "This stream has not started yet." }, 409);
    }

    const provider = getProvider(deps);
    const ttlSeconds = canPublish ? LIVE_HOST_TOKEN_TTL_SECONDS : LIVE_VIEWER_TOKEN_TTL_SECONDS;

    let minted: { token: string; wsUrl: string; expiresInSeconds: number };
    try {
      minted = await provider.mintToken({
        roomName: stream.room_name,
        identity: auth.userId,
        name: auth.displayName || auth.username,
        role,
        canPublish,
        ttlSeconds,
        metadata: JSON.stringify({ role, username: auth.username }),
      });
    } catch (err) {
      if (err instanceof LiveProviderNotConfiguredError) {
        return json(
          {
            error: err.message,
            code: "LIVE_PROVIDER_NOT_CONFIGURED",
            missingEnv: err.missingEnv,
          },
          503,
        );
      }
      throw err;
    }

    await db.from("live_stream_participants").upsert(
      {
        stream_id: stream.id,
        user_id: auth.userId,
        role,
        state: "joined",
        can_publish: canPublish,
        joined_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: "stream_id,user_id" },
    );

    return json(
      {
        provider: "livekit",
        wsUrl: minted.wsUrl,
        token: minted.token,
        roomName: stream.room_name,
        identity: auth.userId,
        role,
        canPublish,
        expiresInSeconds: minted.expiresInSeconds,
      },
      200,
    );
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Could not mint streaming credentials." },
      500,
    );
  }
}

export async function handleLiveHeartbeatRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required." }, 401);

  let rawBody: unknown = {};
  try {
    rawBody = await request.json();
  } catch {
    rawBody = {};
  }
  const parsed = liveHeartbeatSchema.safeParse(rawBody);
  if (!parsed.success) return json({ error: "Invalid heartbeat payload." }, 400);

  try {
    const db = defaultServiceSupabase(deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);
    if (stream.status === "ended") {
      return json({ status: "ended", viewerCount: 0 }, 200);
    }

    const nowIso = new Date().toISOString();
    if (parsed.data.role === "host" && stream.host_id === auth.userId) {
      await db
        .from("live_streams")
        .update({ last_host_heartbeat_at: nowIso, updated_at: nowIso })
        .eq("id", stream.id);
    } else {
      const access = await checkCanViewStream(db, stream, auth.userId);
      if (!access.allowed) return json({ error: access.reason ?? "Forbidden." }, 403);

      const shard =
        Array.from(auth.userId).reduce((acc, ch) => acc + ch.charCodeAt(0), 0) % 16;
      await db.from("live_stream_viewer_buckets").upsert(
        {
          stream_id: stream.id,
          viewer_id: auth.userId,
          bucket_shard: shard,
          last_heartbeat_at: nowIso,
        },
        { onConflict: "stream_id,viewer_id" },
      );
    }

    const { data: countData } = await db.rpc("live_stream_refresh_viewer_count", {
      p_stream_id: stream.id,
      p_stale_seconds: 60,
    });

    return json(
      {
        status: stream.status,
        viewerCount: typeof countData === "number" ? countData : stream.viewer_count,
      },
      200,
    );
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Heartbeat failed." },
      500,
    );
  }
}

export async function handleLiveParticipantActionRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required." }, 401);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }

  const parsed = participantActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? "Invalid action payload." }, 400);
  }

  try {
    const db = defaultServiceSupabase(deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);

    const { action, targetUserId } = parsed.data;
    const isHost = stream.host_id === auth.userId;

    const { data: callerParticipant } = await db
      .from("live_stream_participants")
      .select("role, state")
      .eq("stream_id", stream.id)
      .eq("user_id", auth.userId)
      .maybeSingle();

    const isModerator =
      !isHost &&
      callerParticipant?.role === "moderator" &&
      ["invited", "joined"].includes(callerParticipant.state);

    if (action === "accept_cohost") {
      if (targetUserId !== auth.userId) {
        return json({ error: "Users can only accept their own co-host invitation." }, 403);
      }
      const { data: invite } = await db
        .from("live_stream_participants")
        .select("*")
        .eq("stream_id", stream.id)
        .eq("user_id", auth.userId)
        .maybeSingle();
      if (!invite || invite.role !== "cohost" || invite.state === "banned" || invite.state === "removed") {
        return json({ error: "No valid co-host invitation found." }, 403);
      }
      const { data: updated } = await db
        .from("live_stream_participants")
        .update({
          state: "joined",
          can_publish: true,
          joined_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("stream_id", stream.id)
        .eq("user_id", auth.userId)
        .select("*")
        .single();
      return json({ participant: updated }, 200);
    }

    if (["invite_cohost", "revoke_cohost", "promote_moderator", "demote_moderator"].includes(action)) {
      if (!isHost) {
        return json({ error: "Only the stream host can manage co-hosts and moderators." }, 403);
      }
    } else if (!isHost && !isModerator) {
      return json({ error: "Host or moderator permission required." }, 403);
    }

    if (targetUserId === stream.host_id) {
      return json({ error: "Cannot modify the host role or remove the host." }, 400);
    }

    const nowIso = new Date().toISOString();
    const provider = getProvider(deps);

    let role: LiveStreamRole = "viewer";
    let state = "joined";
    let canPublish = false;

    if (action === "invite_cohost") {
      if (!stream.allow_cohosts) {
        return json({ error: "Co-hosting is disabled for this stream." }, 409);
      }
      role = "cohost";
      state = "invited";
      canPublish = true;
    } else if (action === "revoke_cohost") {
      role = "viewer";
      state = "joined";
      canPublish = false;
    } else if (action === "promote_moderator") {
      role = "moderator";
      state = "joined";
      canPublish = false;
    } else if (action === "demote_moderator") {
      role = "viewer";
      state = "joined";
      canPublish = false;
    } else if (action === "remove_viewer" || action === "ban_viewer") {
      role = "viewer";
      state = action === "ban_viewer" ? "banned" : "removed";
      canPublish = false;
      if (provider.getStatus().configured) {
        await provider.removeParticipant(stream.room_name, targetUserId).catch(() => {});
      }
      await db
        .from("live_stream_viewer_buckets")
        .delete()
        .eq("stream_id", stream.id)
        .eq("viewer_id", targetUserId);
    }

    const { data: updated, error } = await db
      .from("live_stream_participants")
      .upsert(
        {
          stream_id: stream.id,
          user_id: targetUserId,
          role,
          state,
          can_publish: canPublish,
          invited_by: auth.userId,
          updated_at: nowIso,
        },
        { onConflict: "stream_id,user_id" },
      )
      .select("*")
      .single();

    if (error) throw error;
    return json({ participant: updated }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Participant action failed." },
      500,
    );
  }
}

export async function handleModerateLiveCommentRequest(
  request: Request,
  streamId: string,
  deps?: LiveServerDeps,
): Promise<Response> {
  const auth = await defaultAuthenticate(request, deps);
  if (!auth) return json({ error: "Authentication required." }, 401);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }
  const parsed = moderateCommentSchema.safeParse(rawBody);
  if (!parsed.success) return json({ error: "Invalid moderation request." }, 400);

  try {
    const db = defaultServiceSupabase(deps);
    const stream = await loadStream(db, streamId);
    if (!stream) return json({ error: "Live stream not found." }, 404);

    const isHost = stream.host_id === auth.userId;
    const { data: modRow } = await db
      .from("live_stream_participants")
      .select("role, state")
      .eq("stream_id", stream.id)
      .eq("user_id", auth.userId)
      .maybeSingle();
    const isMod = !isHost && modRow?.role === "moderator" && modRow.state !== "banned";
    if (!isHost && !isMod) {
      return json({ error: "Host or moderator permission required." }, 403);
    }

    const { commentId, action } = parsed.data;
    const nowIso = new Date().toISOString();

    const patch =
      action === "delete"
        ? { deleted_at: nowIso, deleted_by: auth.userId, is_pinned: false }
        : { is_pinned: action === "pin" };

    const { data: updated, error } = await db
      .from("live_stream_comments")
      .update(patch)
      .eq("id", commentId)
      .eq("stream_id", stream.id)
      .select("*")
      .single();

    if (error) throw error;
    return json({ comment: updated }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Could not moderate comment." },
      500,
    );
  }
}

export async function handleLiveKitWebhookRequest(
  request: Request,
  deps?: LiveServerDeps,
): Promise<Response> {
  const provider = getProvider(deps);
  if (!provider.getStatus().configured) {
    return json({ error: "LiveKit webhook secret not configured." }, 503);
  }

  const rawBody = await request.text();
  const authHeader = request.headers.get("authorization");

  let event;
  try {
    event = await provider.verifyWebhook(rawBody, authHeader);
  } catch {
    return json({ error: "Invalid LiveKit webhook signature." }, 401);
  }

  try {
    const db = defaultServiceSupabase(deps);
    const roomName = event.room?.name;
    if (!roomName) return json({ ok: true, ignored: true }, 200);

    const { data: stream } = await db
      .from("live_streams")
      .select("id, status, started_at")
      .eq("room_name", roomName)
      .maybeSingle();
    if (!stream) return json({ ok: true, ignored: true }, 200);

    const nowIso = new Date().toISOString();
    if (event.event === "room_started" && stream.status === "preparing") {
      await db
        .from("live_streams")
        .update({
          status: "live",
          started_at: stream.started_at ?? nowIso,
          last_host_heartbeat_at: nowIso,
          updated_at: nowIso,
        })
        .eq("id", stream.id);
    } else if (event.event === "room_finished" && stream.status !== "ended") {
      await db
        .from("live_streams")
        .update({
          status: "ended",
          ended_at: nowIso,
          ended_reason: "room_finished",
          viewer_count: 0,
          updated_at: nowIso,
        })
        .eq("id", stream.id);
      await db.from("live_stream_viewer_buckets").delete().eq("stream_id", stream.id);
    } else if (event.event === "participant_joined" && event.participant?.identity) {
      await db
        .from("live_stream_participants")
        .update({ state: "joined", last_seen_at: nowIso, updated_at: nowIso })
        .eq("stream_id", stream.id)
        .eq("user_id", event.participant.identity);
    } else if (event.event === "participant_left" && event.participant?.identity) {
      await db
        .from("live_stream_participants")
        .update({ state: "left", left_at: nowIso, updated_at: nowIso })
        .eq("stream_id", stream.id)
        .eq("user_id", event.participant.identity);
      await db
        .from("live_stream_viewer_buckets")
        .delete()
        .eq("stream_id", stream.id)
        .eq("viewer_id", event.participant.identity);
      await db.rpc("live_stream_refresh_viewer_count", {
        p_stream_id: stream.id,
        p_stale_seconds: 60,
      });
    }

    return json({ ok: true, event: event.event }, 200);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Webhook processing error." },
      500,
    );
  }
}
