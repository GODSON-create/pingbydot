export type PingEngagementEventType =
  | "account_created"
  | "email_verified"
  | "profile_completed"
  | "first_ping_published"
  | "ping_engagement_received"
  | "hub_discovered"
  | "hub_joined"
  | "clip_published"
  | "clip_engagement_received"
  | "live_session_started"
  | "live_session_joined"
  | "live_session_ended"
  | "important_conversation_received"
  | "onboarding_abandoned"
  | "repeated_technical_errors"
  | "inactivity_threshold_reached";

export type CommunicationChannel =
  | "in_app"
  | "push"
  | "transactional_email"
  | "engagement_email"
  | "contextual_banner"
  | "weekly_digest"
  | "feedback_prompt";

export type CommunicationCategory =
  "transactional" | "activation" | "discovery" | "creator" | "retention";

export interface PingEngagementEvent {
  eventId: string;
  userId: string;
  type: PingEngagementEventType;
  occurredAt: string;
  metadata?: Record<string, unknown>;
}

export interface UserCommunicationPreferences {
  engagementOptOut: boolean;
  disabledChannels: readonly CommunicationChannel[];
  disabledCategories: readonly CommunicationCategory[];
  quietHours?: {
    startHourLocal: number; // 0..23
    endHourLocal: number; // 0..23
  };
  maxOptionalMessagesPerDay: number;
}

export interface EngagementEvaluationContext {
  event: PingEngagementEvent;
  preferences: UserCommunicationPreferences;
  userState: {
    profileCompleted: boolean;
    hasPublishedFirstPing: boolean;
    isCurrentlyActive: boolean;
    localHour: number; // 0..23
  };
  recentEventIds: ReadonlySet<string>;
  optionalMessagesSentLast24h: number;
  recentSimilarSentAt?: string | null;
  nowIso?: string;
}

export interface EngagementRule {
  id: string;
  journey: "welcome_activation" | "discovery" | "creator_builder" | "retention";
  trigger: PingEngagementEventType;
  category: CommunicationCategory;
  channel: CommunicationChannel;
  cooldownHours: number;
  suppressIf?: (ctx: EngagementEvaluationContext) => string | null;
}

export interface EngagementDecision {
  deliver: boolean;
  ruleId: string;
  channel: CommunicationChannel;
  category: CommunicationCategory;
  suppressionReason: string | null;
}

export const DEFAULT_ENGAGEMENT_JOURNEYS: readonly EngagementRule[] = [
  {
    id: "welcome-profile-nudge",
    journey: "welcome_activation",
    trigger: "onboarding_abandoned",
    category: "activation",
    channel: "in_app",
    cooldownHours: 48,
    suppressIf: (ctx) => (ctx.userState.profileCompleted ? "action_already_completed" : null),
  },
  {
    id: "activation-first-ping",
    journey: "welcome_activation",
    trigger: "profile_completed",
    category: "activation",
    channel: "contextual_banner",
    cooldownHours: 72,
    suppressIf: (ctx) => (ctx.userState.hasPublishedFirstPing ? "action_already_completed" : null),
  },
  {
    id: "creator-ping-engagement",
    journey: "creator_builder",
    trigger: "ping_engagement_received",
    category: "creator",
    channel: "push",
    cooldownHours: 6,
  },
  {
    id: "retention-inactivity-digest",
    journey: "retention",
    trigger: "inactivity_threshold_reached",
    category: "retention",
    channel: "engagement_email",
    cooldownHours: 168,
    suppressIf: (ctx) => (ctx.userState.isCurrentlyActive ? "user_already_active" : null),
  },
] as const;

function isWithinQuietHours(
  localHour: number,
  quietHours?: UserCommunicationPreferences["quietHours"],
): boolean {
  if (!quietHours) return false;
  const { startHourLocal, endHourLocal } = quietHours;
  if (startHourLocal === endHourLocal) return false;
  if (startHourLocal < endHourLocal) {
    return localHour >= startHourLocal && localHour < endHourLocal;
  }
  return localHour >= startHourLocal || localHour < endHourLocal;
}

/**
 * Evaluates whether an engagement communication should be delivered.
 * Enforces idempotency, completed-action suppression, active-user suppression,
 * opt-outs, quiet hours, cooldowns, and frequency caps while keeping transactional
 * security communications strictly separate.
 */
export function evaluateEngagementRule(
  rule: EngagementRule,
  ctx: EngagementEvaluationContext,
): EngagementDecision {
  const base = { ruleId: rule.id, channel: rule.channel, category: rule.category };

  if (ctx.recentEventIds.has(ctx.event.eventId)) {
    return { ...base, deliver: false, suppressionReason: "duplicate_event_id" };
  }

  // Transactional/security communications bypass optional marketing opt-outs and frequency caps
  if (rule.category !== "transactional") {
    if (ctx.preferences.engagementOptOut) {
      return { ...base, deliver: false, suppressionReason: "user_opted_out" };
    }
    if (ctx.preferences.disabledCategories.includes(rule.category)) {
      return { ...base, deliver: false, suppressionReason: "category_disabled" };
    }
    if (ctx.preferences.disabledChannels.includes(rule.channel)) {
      return { ...base, deliver: false, suppressionReason: "channel_disabled" };
    }
    if (ctx.optionalMessagesSentLast24h >= ctx.preferences.maxOptionalMessagesPerDay) {
      return { ...base, deliver: false, suppressionReason: "frequency_cap_reached" };
    }
    if (isWithinQuietHours(ctx.userState.localHour, ctx.preferences.quietHours)) {
      return { ...base, deliver: false, suppressionReason: "quiet_hours_active" };
    }
  }

  if (rule.suppressIf) {
    const reason = rule.suppressIf(ctx);
    if (reason) {
      return { ...base, deliver: false, suppressionReason: reason };
    }
  }

  if (ctx.recentSimilarSentAt) {
    const nowMs = Date.parse(ctx.nowIso ?? ctx.event.occurredAt);
    const prevMs = Date.parse(ctx.recentSimilarSentAt);
    if (Number.isFinite(nowMs) && Number.isFinite(prevMs)) {
      const hoursElapsed = (nowMs - prevMs) / (1000 * 60 * 60);
      if (hoursElapsed < rule.cooldownHours) {
        return { ...base, deliver: false, suppressionReason: "cooldown_active" };
      }
    }
  }

  return { ...base, deliver: true, suppressionReason: null };
}
