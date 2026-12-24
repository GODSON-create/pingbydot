export type FeedbackTriggerContext =
  | "post_onboarding"
  | "first_ping_published"
  | "hub_joined"
  | "live_session_attended"
  | "clips_used"
  | "workflow_completed"
  | "repeated_technical_errors";

export type FeedbackCategory =
  "usability" | "performance" | "reliability" | "content_discovery" | "general";

export interface FeedbackPromptPolicy {
  maxPromptsPer14Days: number;
  cooldownDaysAfterDismissal: number;
}

export const DEFAULT_FEEDBACK_PROMPT_POLICY: FeedbackPromptPolicy = {
  maxPromptsPer14Days: 2,
  cooldownDaysAfterDismissal: 14,
};

export interface FeedbackPromptEligibilityInput {
  context: FeedbackTriggerContext;
  userOptedOut: boolean;
  dismissedContexts: ReadonlySet<FeedbackTriggerContext>;
  submittedContexts: ReadonlySet<FeedbackTriggerContext>;
  promptsShownLast14Days: number;
  lastDismissedAt?: string | null;
  nowIso: string;
  policy?: FeedbackPromptPolicy;
}

export interface FeedbackSubmission {
  id: string;
  userId: string;
  context: FeedbackTriggerContext;
  category: FeedbackCategory;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  productArea: string;
  visibility: "private_admin_only";
  createdAt: string;
}

export function shouldShowFeedbackPrompt(input: FeedbackPromptEligibilityInput): {
  show: boolean;
  reason: string | null;
} {
  const policy = input.policy ?? DEFAULT_FEEDBACK_PROMPT_POLICY;

  if (input.userOptedOut) {
    return { show: false, reason: "user_opted_out" };
  }
  if (input.submittedContexts.has(input.context)) {
    return { show: false, reason: "already_submitted_for_context" };
  }
  if (input.dismissedContexts.has(input.context)) {
    return { show: false, reason: "dismissed_by_user" };
  }
  if (input.promptsShownLast14Days >= policy.maxPromptsPer14Days) {
    return { show: false, reason: "frequency_limit_reached" };
  }
  if (input.lastDismissedAt) {
    const nowMs = Date.parse(input.nowIso);
    const dismissedMs = Date.parse(input.lastDismissedAt);
    if (Number.isFinite(nowMs) && Number.isFinite(dismissedMs)) {
      const daysElapsed = (nowMs - dismissedMs) / (1000 * 60 * 60 * 24);
      if (daysElapsed < policy.cooldownDaysAfterDismissal) {
        return { show: false, reason: "dismissal_cooldown_active" };
      }
    }
  }
  return { show: true, reason: null };
}

export function createPrivateFeedbackRecord(params: {
  id: string;
  userId: string;
  context: FeedbackTriggerContext;
  category: FeedbackCategory;
  rating: 1 | 2 | 3 | 4 | 5;
  comment?: string;
  productArea: string;
  createdAt?: string;
}): FeedbackSubmission {
  const trimmed = params.comment?.trim();
  return {
    id: params.id,
    userId: params.userId,
    context: params.context,
    category: params.category,
    rating: params.rating,
    ...(trimmed ? { comment: trimmed.slice(0, 1000) } : {}),
    productArea: params.productArea,
    visibility: "private_admin_only",
    createdAt: params.createdAt ?? new Date().toISOString(),
  };
}
