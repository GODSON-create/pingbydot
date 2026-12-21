import { z } from "zod";

export type LiveStreamVisibility = "public" | "followers" | "hub" | "private";
export type LiveStreamStatus = "idle" | "preparing" | "live" | "ending" | "ended";
export type LiveStreamRole = "host" | "cohost" | "moderator" | "viewer";
export type LiveParticipantState = "invited" | "joined" | "left" | "removed" | "banned";
export type LiveStreamEndedReason =
  | "host_ended"
  | "abandoned_timeout"
  | "moderation"
  | "provider_error"
  | "room_finished";

export interface LiveStreamProfile {
  id: string;
  username: string;
  display_name: string | null;
  avatar_url: string | null;
}

export interface LiveStream {
  id: string;
  host_id: string;
  hub_id: string | null;
  title: string;
  description: string;
  cover_image_url: string | null;
  visibility: LiveStreamVisibility;
  status: LiveStreamStatus;
  provider: "livekit";
  room_name: string;
  announcement_ping_id: string | null;
  allow_comments: boolean;
  allow_cohosts: boolean;
  scheduled_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  last_host_heartbeat_at: string | null;
  ended_reason: LiveStreamEndedReason | null;
  viewer_count: number;
  peak_viewer_count: number;
  created_at: string;
  updated_at: string;
  host?: LiveStreamProfile | null;
}

export interface LiveStreamParticipant {
  id: string;
  stream_id: string;
  user_id: string;
  role: LiveStreamRole;
  state: LiveParticipantState;
  can_publish: boolean;
  invited_by: string | null;
  joined_at: string | null;
  last_seen_at: string | null;
  left_at: string | null;
  created_at: string;
  updated_at: string;
  user?: LiveStreamProfile | null;
}

export interface LiveStreamComment {
  id: string;
  stream_id: string;
  user_id: string;
  body: string;
  is_pinned: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  user?: LiveStreamProfile | null;
}

export interface LiveProviderStatus {
  provider: "livekit";
  configured: boolean;
  wsUrlConfigured: boolean;
  missingEnv: string[];
}

export interface LiveTokenResponse {
  provider: "livekit";
  wsUrl: string;
  token: string;
  roomName: string;
  identity: string;
  role: LiveStreamRole;
  canPublish: boolean;
  expiresInSeconds: number;
}

export const LIVE_REACTION_EMOJIS = ["❤️", "🔥", "👏", "🎉", "💡"] as const;
export type LiveReactionEmoji = (typeof LIVE_REACTION_EMOJIS)[number];

/**
 * Authoritative stream lifecycle state machine:
 *   idle -> preparing -> live -> ending -> ended
 * Also allows safe cancellation/abort from idle/preparing -> ending/ended.
 */
export const ALLOWED_LIVE_TRANSITIONS: Record<LiveStreamStatus, readonly LiveStreamStatus[]> = {
  idle: ["preparing", "ending", "ended"],
  preparing: ["live", "ending", "ended"],
  live: ["ending", "ended"],
  ending: ["ended"],
  ended: [],
};

export function canTransitionLiveStatus(
  from: LiveStreamStatus,
  to: LiveStreamStatus,
): boolean {
  if (from === to) return true;
  return ALLOWED_LIVE_TRANSITIONS[from].includes(to);
}

export function isLiveStreamActive(status: LiveStreamStatus): boolean {
  return status === "preparing" || status === "live";
}

export const createLiveStreamSchema = z
  .object({
    title: z.string().trim().min(1, "Stream title is required").max(120),
    description: z.string().trim().max(1000).optional().default(""),
    coverImageUrl: z
      .string()
      .trim()
      .url()
      .max(2048)
      .refine((v) => /^https?:\/\//i.test(v), "Cover image must use http/https")
      .nullable()
      .optional(),
    visibility: z.enum(["public", "followers", "hub", "private"]).default("public"),
    hubId: z.string().uuid().nullable().optional(),
    allowComments: z.boolean().optional().default(true),
    allowCohosts: z.boolean().optional().default(true),
    scheduledAt: z.string().datetime().nullable().optional(),
    announcementPingId: z.string().uuid().nullable().optional(),
  })
  .superRefine((val, ctx) => {
    if (val.visibility === "hub" && !val.hubId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["hubId"],
        message: "A Hub must be selected for Hub-only streams.",
      });
    }
  });

export const transitionLiveStreamSchema = z.object({
  status: z.enum(["preparing", "live", "ending", "ended"]),
  endedReason: z
    .enum(["host_ended", "abandoned_timeout", "moderation", "provider_error", "room_finished"])
    .optional(),
});

export const participantActionSchema = z.object({
  action: z.enum([
    "invite_cohost",
    "accept_cohost",
    "revoke_cohost",
    "remove_viewer",
    "ban_viewer",
    "promote_moderator",
    "demote_moderator",
  ]),
  targetUserId: z.string().uuid(),
});

export const moderateCommentSchema = z.object({
  commentId: z.string().uuid(),
  action: z.enum(["delete", "pin", "unpin"]),
});

export const liveHeartbeatSchema = z.object({
  role: z.enum(["host", "viewer"]).default("viewer"),
});

export const liveCommentCreateSchema = z.object({
  body: z.string().trim().min(1).max(400),
});

export const liveReportCreateSchema = z.object({
  reason: z.string().trim().min(3).max(120),
  details: z.string().trim().max(1000).optional().default(""),
});

export const LIVE_HOST_TOKEN_TTL_SECONDS = 900; // 15 minutes
export const LIVE_VIEWER_TOKEN_TTL_SECONDS = 600; // 10 minutes
export const LIVE_ABANDONED_TIMEOUT_SECONDS = 180; // 3 minutes without host heartbeat
