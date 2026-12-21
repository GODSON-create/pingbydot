import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { appPath } from "@/lib/site";
import type {
  LiveProviderStatus,
  LiveReactionEmoji,
  LiveStream,
  LiveStreamComment,
  LiveStreamParticipant,
  LiveStreamRole,
  LiveStreamStatus,
  LiveStreamVisibility,
  LiveTokenResponse,
} from "./types";

async function getAccessToken(): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function liveApiFetch<T>(
  path: string,
  init: RequestInit = {},
  requireAuth = false,
): Promise<T> {
  const token = await getAccessToken();
  if (requireAuth && !token) {
    throw new Error("Please sign in to perform this live streaming action.");
  }
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(appPath(path), { ...init, headers });
  const payload = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const err = new Error(
      typeof payload["error"] === "string" ? payload["error"] : `Request failed (${res.status})`,
    ) as Error & { status?: number; code?: string; missingEnv?: string[] };
    err.status = res.status;
    if (typeof payload["code"] === "string") err.code = payload["code"];
    if (Array.isArray(payload["missingEnv"])) {
      err.missingEnv = payload["missingEnv"].map((x) => String(x));
    }
    throw err;
  }
  return payload as T;
}

export function liveProviderStatusQuery() {
  return queryOptions({
    queryKey: ["live-provider-status"],
    staleTime: 60_000,
    queryFn: () => liveApiFetch<LiveProviderStatus>("/api/live/status"),
  });
}

export function activeLiveStreamsQuery(includeEnded = false) {
  return queryOptions({
    queryKey: ["live-streams", includeEnded ? "all" : "active"],
    staleTime: 10_000,
    refetchInterval: 15_000,
    queryFn: async (): Promise<LiveStream[]> => {
      const qs = includeEnded ? "?status=all" : "";
      const data = await liveApiFetch<{ streams: LiveStream[] }>(`/api/live/streams${qs}`);
      return data.streams ?? [];
    },
  });
}

export interface LiveStreamDetailResponse {
  stream: LiveStream;
  viewerRole: LiveStreamRole;
  viewerCanPublish: boolean;
  participants: LiveStreamParticipant[];
  providerStatus: LiveProviderStatus;
}

export function liveStreamDetailQuery(streamId?: string) {
  return queryOptions({
    queryKey: ["live-stream", streamId ?? ""],
    enabled: Boolean(streamId),
    staleTime: 5_000,
    queryFn: () => liveApiFetch<LiveStreamDetailResponse>(`/api/live/streams/${streamId}`),
  });
}

export async function createLiveStream(input: {
  title: string;
  description?: string;
  coverImageUrl?: string | null;
  visibility: LiveStreamVisibility;
  hubId?: string | null;
  allowComments?: boolean;
  allowCohosts?: boolean;
  scheduledAt?: string | null;
  announcementPingId?: string | null;
}): Promise<{ stream: LiveStream; providerStatus: LiveProviderStatus }> {
  return liveApiFetch("/api/live/streams", {
    method: "POST",
    body: JSON.stringify(input),
  }, true);
}

export async function transitionLiveStream(
  streamId: string,
  status: LiveStreamStatus,
  endedReason?: "host_ended" | "abandoned_timeout" | "moderation" | "provider_error",
): Promise<{ stream: LiveStream }> {
  return liveApiFetch(
    `/api/live/streams/${streamId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ status, ...(endedReason ? { endedReason } : {}) }),
    },
    true,
  );
}

export async function mintLiveStreamToken(streamId: string): Promise<LiveTokenResponse> {
  return liveApiFetch(`/api/live/streams/${streamId}/token`, { method: "POST" }, true);
}

export async function sendLiveHeartbeat(
  streamId: string,
  role: "host" | "viewer",
): Promise<{ status: LiveStreamStatus; viewerCount: number }> {
  return liveApiFetch(
    `/api/live/streams/${streamId}/heartbeat`,
    {
      method: "POST",
      body: JSON.stringify({ role }),
    },
    true,
  );
}

export async function performLiveParticipantAction(
  streamId: string,
  action:
    | "invite_cohost"
    | "accept_cohost"
    | "revoke_cohost"
    | "remove_viewer"
    | "ban_viewer"
    | "promote_moderator"
    | "demote_moderator",
  targetUserId: string,
): Promise<{ participant: LiveStreamParticipant }> {
  return liveApiFetch(
    `/api/live/streams/${streamId}/participants`,
    {
      method: "POST",
      body: JSON.stringify({ action, targetUserId }),
    },
    true,
  );
}

export async function moderateLiveComment(
  streamId: string,
  commentId: string,
  action: "delete" | "pin" | "unpin",
): Promise<{ comment: LiveStreamComment }> {
  return liveApiFetch(
    `/api/live/streams/${streamId}/comments`,
    {
      method: "PATCH",
      body: JSON.stringify({ commentId, action }),
    },
    true,
  );
}

export async function fetchLiveComments(streamId: string): Promise<LiveStreamComment[]> {
  const { data, error } = await (supabase as any)
    .from("live_stream_comments")
    .select("id, stream_id, user_id, body, is_pinned, deleted_at, deleted_by, created_at")
    .eq("stream_id", streamId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })
    .limit(100);
  if (error) {
    // Graceful empty list if migration 0056 is not applied remotely yet
    return [];
  }
  return (data ?? []) as LiveStreamComment[];
}

export async function postLiveComment(
  streamId: string,
  userId: string,
  body: string,
): Promise<LiveStreamComment> {
  const { data, error } = await (supabase as any)
    .from("live_stream_comments")
    .insert({
      stream_id: streamId,
      user_id: userId,
      body: body.trim(),
    })
    .select("id, stream_id, user_id, body, is_pinned, deleted_at, deleted_by, created_at")
    .single();
  if (error) throw error;
  return data as LiveStreamComment;
}

export async function submitLiveReport(
  streamId: string,
  reporterId: string,
  reason: string,
  details: string,
): Promise<void> {
  const { error } = await (supabase as any).from("live_stream_reports").insert({
    stream_id: streamId,
    reporter_id: reporterId,
    reason: reason.trim(),
    details: details.trim(),
  });
  if (error) throw error;
}

export interface LiveReactionBurst {
  id: string;
  emoji: LiveReactionEmoji;
  createdAt: number;
}
