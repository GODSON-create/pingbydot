/**
 * PING LEARN — Curriculum, Membership Entitlements, Assessment Integrity & Financial Controls
 *
 * Implements Part A of the Ping Product Addendum:
 * - Builder Plus (₦3,000 reference plan): LEAPFROG ONLY ($2,000 reference value),
 *   then periodic monthly release of additional courses ONLY after real assessment-verified
 *   Leapfrog completion (configurable by admins).
 * - Builder Pro (₦30,000 reference plan): Complete 10-course library ($10,000 aggregate
 *   reference value) + Ping Spotlight consideration eligibility. Upgrading preserves
 *   Leapfrog progress/certificates with zero duplicate enrolments or duplicate charges.
 * - Expiry & Downgrade: Recalculates active course access while permanently retaining
 *   completed lessons, exercise submissions, milestones, and earned certificates.
 * - Financial Separation: Explicitly separates reference value, membership entitlement,
 *   approved educational grant allocation, released credits, redeemed credits, and actual
 *   delivery cost. NEVER awards the $10,000 reference value as unrestricted cash or DOT.
 */

import { queryOptions, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import type { MembershipSlug } from "@/lib/memberships";
import { submitLearnAssessment } from "@/lib/learn.functions";

export type LearnAccessStatus = "active" | "paused_expired" | "completed_retained" | "locked";

export type LearnGrantSource =
  | "builder_plus_entry"
  | "builder_plus_monthly_release"
  | "builder_pro_full_library"
  | "admin_grant";

export interface LearnLesson {
  id: string;
  playNumber: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
  hasExercise: boolean;
  exercisePrompt?: string | undefined;
}

export interface LearnAssessmentQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface LearnCourse {
  slug: string;
  sortOrder: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  isEntryCourse: boolean;
  referenceValueUsd: number;
  approvedGrantAllocationDot: number;
  deliveryCostEstimateUsd: number;
  minAssessmentScore: number;
  lessons: LearnLesson[];
  assessmentQuestions: LearnAssessmentQuestion[];
}

export interface LearnCourseSummary {
  slug: string;
  sortOrder: number;
  title: string;
  shortTitle: string;
  subtitle: string;
  description: string;
  isEntryCourse: boolean;
  referenceValueUsd: number;
  approvedGrantAllocationDot: number;
  deliveryCostEstimateUsd: number;
  minAssessmentScore: number;
  lessonCount: number;
}

export type LearnCourseContent = Omit<LearnCourse, "assessmentQuestions"> & {
  assessmentQuestions: Array<Omit<LearnAssessmentQuestion, "correctIndex">>;
};

export interface CourseReleaseSchedule {
  requireLeapfrogCompletion: boolean;
  releaseIntervalDays: number;
  coursesPerCycle: number;
  minAssessmentScore: number;
  releaseOrder: string[];
}

export interface CourseEntitlementRecord {
  courseSlug: string;
  accessStatus: LearnAccessStatus;
  grantSource: LearnGrantSource | null;
  unlockedAt: string | null;
  expiresAt: string | null;
  nextReleaseAt: string | null;
  lockReason: string | null;
  // Financial & Grant Control Breakdown (Section 6)
  referenceValueUsd: number;
  approvedGrantDot: number;
  releasedGrantDot: number;
  redeemedGrantDot: number;
  actualDeliveryCostUsd: number;
}

export interface CourseProgressRecord {
  courseSlug: string;
  completedLessonIds: string[];
  submittedExercises: Record<string, string>;
  milestonesCompleted: number;
  assessmentAttempts: number;
  assessmentScore: number | null;
  assessmentPassed: boolean;
  completedAt: string | null;
  certificateCode: string | null;
  certificateIssuedAt: string | null;
}

export const BUILDER_PLUS_PRICE_NGN = 3_000;
export const BUILDER_PRO_PRICE_NGN = 30_000;

export const DEFAULT_COURSE_RELEASE_SCHEDULE: CourseReleaseSchedule = {
  requireLeapfrogCompletion: true,
  releaseIntervalDays: 30,
  coursesPerCycle: 1,
  minAssessmentScore: 70,
  releaseOrder: [
    "brand-builder",
    "be-fundable",
    "content-engine",
    "growth-engine",
    "ai-operator",
    "sales-playbook",
    "money-matters",
    "build-your-team",
    "scale-without-borders",
  ],
};

export const PING_LEARN_COURSE_CATALOG: readonly LearnCourseSummary[] = [
  {
    slug: "leapfrog",
    sortOrder: 1,
    title: "LEAPFROG — Build a Successful Business in 90 Days Using AI",
    shortTitle: "Leapfrog",
    subtitle:
      "Seven strategic plays to validate, launch, and generate real traction in 90 days using AI.",
    description:
      "Included with Builder Plus (₦3,000) and Builder Pro (₦30,000). Complete all seven strategic plays, practical exercises, and the verified completion assessment to earn your permanent Leapfrog certificate and unlock periodic Builder Plus course releases.",
    isEntryCourse: true,
    referenceValueUsd: 2000,
    approvedGrantAllocationDot: 100,
    deliveryCostEstimateUsd: 45,
    minAssessmentScore: 70,
    lessonCount: 7,
  },
  {
    slug: "brand-builder",
    sortOrder: 2,
    title: "Brand Builder",
    shortTitle: "Brand Builder",
    subtitle: "Positioning, visual identity, narrative clarity, and brand trust architecture.",
    description:
      "Craft category positioning, voice guidelines, and proof-driven brand storytelling that differentiates your venture.",
    isEntryCourse: false,
    referenceValueUsd: 1000,
    approvedGrantAllocationDot: 60,
    deliveryCostEstimateUsd: 25,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "be-fundable",
    sortOrder: 3,
    title: "Be Fundable",
    shortTitle: "Be Fundable",
    subtitle: "Capital readiness, data rooms, governance, and credible investor storytelling.",
    description:
      "Prepare investor-grade documentation, clean cap tables, milestone narratives, and grant/equity readiness.",
    isEntryCourse: false,
    referenceValueUsd: 1000,
    approvedGrantAllocationDot: 60,
    deliveryCostEstimateUsd: 25,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "content-engine",
    sortOrder: 4,
    title: "Content Engine",
    shortTitle: "Content Engine",
    subtitle: "Repeatable creator & founder storytelling across Pings, Clips, and Hubs.",
    description:
      "Design a sustainable publishing cadence that turns lived building milestones into inbound trust and opportunities.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "growth-engine",
    sortOrder: 5,
    title: "Growth Engine",
    shortTitle: "Growth Engine",
    subtitle: "Acquisition loops, retention instrumentation, referrals, and unit economics.",
    description:
      "Engineer compounding customer growth based on observed retention, referrals, and disciplined CAC/LTV.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "ai-operator",
    sortOrder: 6,
    title: "AI Operator",
    shortTitle: "AI Operator",
    subtitle: "Operational AI workflows for research, support, QA, and internal velocity.",
    description:
      "Build durable, privacy-respecting AI workflows that multiply small team capacity safely.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "sales-playbook",
    sortOrder: 7,
    title: "The Sales Playbook",
    shortTitle: "The Sales Playbook",
    subtitle: "Consultative discovery, pipeline management, proposals, and closing.",
    description:
      "Build an ethical, repeatable revenue process from first outreach through signed contracts and renewals.",
    isEntryCourse: false,
    referenceValueUsd: 900,
    approvedGrantAllocationDot: 50,
    deliveryCostEstimateUsd: 20,
    minAssessmentScore: 70,
    lessonCount: 6,
  },
  {
    slug: "money-matters",
    sortOrder: 8,
    title: "Money Matters",
    shortTitle: "Money Matters",
    subtitle: "Cash-flow discipline, gross margins, compliance, and financial resilience.",
    description:
      "Master business financial hygiene, runway planning, invoicing discipline, and sustainable profitability.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessonCount: 5,
  },
  {
    slug: "build-your-team",
    sortOrder: 9,
    title: "Build Your Team",
    shortTitle: "Build Your Team",
    subtitle: "Hiring scorecards, delegation, onboarding, and high-trust execution.",
    description:
      "Recruit, onboard, and lead mission-aligned collaborators while maintaining clear ownership and culture.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessonCount: 5,
  },
  {
    slug: "scale-without-borders",
    sortOrder: 10,
    title: "Scale Without Borders",
    shortTitle: "Scale Without Borders",
    subtitle: "Cross-border payments, regional distribution, localisation, and expansion.",
    description:
      "Expand responsibly across African and international markets using localised channels and compliant infrastructure.",
    isEntryCourse: false,
    referenceValueUsd: 800,
    approvedGrantAllocationDot: 40,
    deliveryCostEstimateUsd: 18,
    minAssessmentScore: 70,
    lessonCount: 5,
  },
];

export const AGGREGATE_LIBRARY_REFERENCE_VALUE_USD = 10_000;

/**
 * Pure deterministic Ping Learn Entitlement Resolver (Sections 1–4 & 6).
 *
 * Guarantees:
 * - Builder Plus -> LEAPFROG ONLY by default (never auto-grants all 10 courses).
 * - Builder Plus periodic unlock -> requires `assessmentPassed === true` on Leapfrog
 *   and follows `schedule.releaseIntervalDays` & `schedule.coursesPerCycle`.
 * - Builder Pro -> immediately unlocks all 10 courses; upgrading from Builder Plus
 *   preserves existing Leapfrog progress & certificates with ZERO duplicate enrolments.
 * - Expiry / Downgrade -> retains completed courses permanently (`completed_retained`),
 *   pauses incomplete courses (`paused_expired`), never erases completed work.
 */
export function resolveLearnEntitlements(input: {
  activePlan: MembershipSlug;
  subscriptionExpired?: boolean | undefined;
  subscriptionExpiresAt?: string | null | undefined;
  progressBySlug: Record<string, CourseProgressRecord>;
  previousEntitlements?:
    | Record<
        string,
        { grantSource: LearnGrantSource; releasedGrantDot?: number; redeemedGrantDot?: number }
      >
    | undefined;
  schedule?: CourseReleaseSchedule | undefined;
  nowMs?: number | undefined;
}): {
  entitlements: CourseEntitlementRecord[];
  spotlightEligible: boolean;
  unlockedCount: number;
  completedCount: number;
  financialSummary: {
    totalReferenceValueUsd: number;
    entitledReferenceValueUsd: number;
    approvedGrantDotTotal: number;
    releasedGrantDotTotal: number;
    redeemedGrantDotTotal: number;
    estimatedDeliveryCostUsd: number;
  };
} {
  const nowMs = input.nowMs ?? Date.now();
  const schedule = input.schedule ?? DEFAULT_COURSE_RELEASE_SCHEDULE;
  const effectivePlan: MembershipSlug = input.subscriptionExpired ? "free" : input.activePlan;

  const leapfrogProgress = input.progressBySlug["leapfrog"];
  const leapfrogVerifiedComplete = Boolean(
    leapfrogProgress?.assessmentPassed && leapfrogProgress.completedAt,
  );

  // Compute Builder Plus periodic additional unlocks after real Leapfrog completion
  let plusPeriodicUnlockedSlugs = new Set<string>();
  let nextReleaseAt: string | null = null;
  if (effectivePlan === "plus" && leapfrogVerifiedComplete && leapfrogProgress?.completedAt) {
    const completedMs = new Date(leapfrogProgress.completedAt).getTime();
    const intervalMs = Math.max(7, schedule.releaseIntervalDays) * 86_400_000;
    const elapsedCycles = Math.max(0, Math.floor((nowMs - completedMs) / intervalMs));
    // 1st additional release unlocked after Leapfrog completion, then +1 per monthly interval
    const eligibleExtraCount = (1 + elapsedCycles) * Math.max(1, schedule.coursesPerCycle);
    plusPeriodicUnlockedSlugs = new Set(schedule.releaseOrder.slice(0, eligibleExtraCount));
    if (eligibleExtraCount < schedule.releaseOrder.length) {
      nextReleaseAt = new Date(completedMs + (elapsedCycles + 1) * intervalMs).toISOString();
    }
  }

  const entitlements: CourseEntitlementRecord[] = PING_LEARN_COURSE_CATALOG.map((course) => {
    const progress = input.progressBySlug[course.slug];
    const isCompleted = Boolean(progress?.assessmentPassed && progress.completedAt);
    const prev = input.previousEntitlements?.[course.slug];

    let accessStatus: LearnAccessStatus = "locked";
    let grantSource: LearnGrantSource | null = prev?.grantSource ?? null;
    let lockReason: string | null = null;

    if (effectivePlan === "pro") {
      accessStatus = isCompleted ? "completed_retained" : "active";
      // Preserve existing Leapfrog grant source on Plus -> Pro upgrade (zero duplicate enrolment!)
      grantSource = prev?.grantSource ?? "builder_pro_full_library";
    } else if (effectivePlan === "plus") {
      if (course.isEntryCourse) {
        accessStatus = isCompleted ? "completed_retained" : "active";
        grantSource = prev?.grantSource ?? "builder_plus_entry";
      } else if (plusPeriodicUnlockedSlugs.has(course.slug)) {
        accessStatus = isCompleted ? "completed_retained" : "active";
        grantSource = prev?.grantSource ?? "builder_plus_monthly_release";
      } else if (isCompleted) {
        accessStatus = "completed_retained";
        grantSource = prev?.grantSource ?? "builder_pro_full_library";
      } else if (prev) {
        accessStatus = "paused_expired";
        lockReason =
          "Paused after downgrade from Builder Pro. Completed work is preserved; renew Pro or unlock via monthly Builder Plus progression.";
      } else if (!leapfrogVerifiedComplete) {
        accessStatus = "locked";
        lockReason =
          "Builder Plus includes Leapfrog first. Complete all Leapfrog lessons, exercises, and the verified assessment to unlock periodic monthly courses — or upgrade to Builder Pro for immediate 10-course access.";
      } else {
        accessStatus = "locked";
        lockReason = `Scheduled for a future Builder Plus release cycle (${schedule.coursesPerCycle} course every ${schedule.releaseIntervalDays} days) — or upgrade to Builder Pro for immediate access.`;
      }
    } else {
      // Free / Expired membership: permanently retain completed courses, pause previously unlocked incomplete ones
      if (isCompleted) {
        accessStatus = "completed_retained";
      } else if (prev) {
        accessStatus = "paused_expired";
        lockReason =
          "Membership expired. Your historical lessons, submissions, and certificates are permanently preserved — renew Builder Plus or Builder Pro to resume.";
      } else {
        accessStatus = "locked";
        lockReason = course.isEntryCourse
          ? "Requires Builder Plus (₦3,000) or Builder Pro (₦30,000)."
          : "Requires Builder Pro (₦30,000) or Builder Plus progression after Leapfrog completion.";
      }
    }

    const releasedDot = isCompleted
      ? course.approvedGrantAllocationDot
      : (prev?.releasedGrantDot ?? 0);

    return {
      courseSlug: course.slug,
      accessStatus,
      grantSource,
      unlockedAt:
        accessStatus === "active" || accessStatus === "completed_retained"
          ? (progress?.completedAt ?? new Date(nowMs).toISOString())
          : null,
      expiresAt: accessStatus === "active" ? (input.subscriptionExpiresAt ?? null) : null,
      nextReleaseAt:
        effectivePlan === "plus" && accessStatus === "locked" && leapfrogVerifiedComplete
          ? nextReleaseAt
          : null,
      lockReason,
      referenceValueUsd: course.referenceValueUsd,
      approvedGrantDot:
        accessStatus === "active" || accessStatus === "completed_retained"
          ? course.approvedGrantAllocationDot
          : 0,
      releasedGrantDot: releasedDot,
      redeemedGrantDot: prev?.redeemedGrantDot ?? 0,
      actualDeliveryCostUsd:
        accessStatus === "active" || accessStatus === "completed_retained"
          ? course.deliveryCostEstimateUsd
          : 0,
    };
  });

  const unlocked = entitlements.filter(
    (e) => e.accessStatus === "active" || e.accessStatus === "completed_retained",
  );
  const completed = entitlements.filter((e) => e.accessStatus === "completed_retained");

  return {
    entitlements,
    spotlightEligible: effectivePlan === "pro",
    unlockedCount: unlocked.length,
    completedCount: completed.length,
    financialSummary: {
      totalReferenceValueUsd: AGGREGATE_LIBRARY_REFERENCE_VALUE_USD,
      entitledReferenceValueUsd: unlocked.reduce((s, e) => s + e.referenceValueUsd, 0),
      approvedGrantDotTotal: unlocked.reduce((s, e) => s + e.approvedGrantDot, 0),
      releasedGrantDotTotal: entitlements.reduce((s, e) => s + e.releasedGrantDot, 0),
      redeemedGrantDotTotal: entitlements.reduce((s, e) => s + e.redeemedGrantDot, 0),
      estimatedDeliveryCostUsd: unlocked.reduce((s, e) => s + e.actualDeliveryCostUsd, 0),
    },
  };
}

/**
 * Evaluates whether a learner satisfies ALL real requirements before unlocking
 * course completion, certification, or Builder Plus next-course eligibility.
 * Prevents gaming by opening lessons without submitting exercises or passing assessment.
 */
export function gradeCourseAssessment(input: {
  course: LearnCourse;
  progress: CourseProgressRecord | undefined;
  answers: Record<string, number>;
}): {
  eligibleForAssessment: boolean;
  missingRequirements: string[];
  score: number;
  passed: boolean;
} {
  const eligibility = checkCourseAssessmentEligibility(input);
  if (!eligibility.eligibleForAssessment) {
    return {
      eligibleForAssessment: false,
      missingRequirements: eligibility.missingRequirements,
      score: 0,
      passed: false,
    };
  }

  const total = input.course.assessmentQuestions.length;
  let correct = 0;
  for (const q of input.course.assessmentQuestions) {
    if (input.answers[q.id] === q.correctIndex) correct += 1;
  }
  const score = total > 0 ? Math.round((correct / total) * 100) : 0;
  return {
    eligibleForAssessment: true,
    missingRequirements: eligibility.missingRequirements,
    score,
    passed: score >= input.course.minAssessmentScore,
  };
}

export function checkCourseAssessmentEligibility(input: {
  course: Pick<LearnCourse, "lessons">;
  progress: CourseProgressRecord | undefined;
}): { eligibleForAssessment: boolean; missingRequirements: string[] } {
  const missing: string[] = [];
  const completedLessons = new Set(input.progress?.completedLessonIds ?? []);
  const submittedExercises = input.progress?.submittedExercises ?? {};

  const missingLessons = input.course.lessons.filter((lesson) => !completedLessons.has(lesson.id));
  if (missingLessons.length > 0) {
    missing.push(`Complete remaining ${missingLessons.length} lesson(s)`);
  }

  const missingExercises = input.course.lessons.filter((lesson) => {
    if (!lesson.hasExercise) return false;
    const submission = submittedExercises[lesson.id];
    return typeof submission !== "string" || submission.trim().length < 15;
  });
  if (missingExercises.length > 0) {
    missing.push(`Submit ${missingExercises.length} practical exercise(s) (min 15 chars each)`);
  }

  return { eligibleForAssessment: missing.length === 0, missingRequirements: missing };
}

const LOCAL_PROGRESS_PREFIX = "ping:learn:progress:";

function readLocalProgress(userId: string): Record<string, CourseProgressRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PROGRESS_PREFIX}${userId}`);
    return raw ? (JSON.parse(raw) as Record<string, CourseProgressRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalProgress(userId: string, map: Record<string, CourseProgressRecord>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(`${LOCAL_PROGRESS_PREFIX}${userId}`, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

function isMissingLearnSchema(err: unknown): boolean {
  const msg = String((err as { message?: string })?.message ?? "").toLowerCase();
  const code = String((err as { code?: string })?.code ?? "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42883" ||
    code === "PGRST202" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  );
}

export function courseReleaseScheduleQuery() {
  return queryOptions({
    queryKey: ["learn-release-schedule"],
    staleTime: 120_000,
    queryFn: async (): Promise<{ migrated: boolean; schedule: CourseReleaseSchedule }> => {
      const { data, error } = await (supabase as any)
        .from("course_release_schedules")
        .select("*")
        .eq("id", "default")
        .maybeSingle();

      if (error) {
        if (!isMissingLearnSchema(error)) throw error;
        return { migrated: false, schedule: DEFAULT_COURSE_RELEASE_SCHEDULE };
      }
      if (!data) return { migrated: true, schedule: DEFAULT_COURSE_RELEASE_SCHEDULE };
      return {
        migrated: true,
        schedule: {
          requireLeapfrogCompletion: Boolean(data.require_leapfrog_completion),
          releaseIntervalDays: Number(data.release_interval_days) || 30,
          coursesPerCycle: Number(data.courses_per_cycle) || 1,
          minAssessmentScore: Number(data.min_assessment_score) || 70,
          releaseOrder: Array.isArray(data.release_order)
            ? data.release_order
            : DEFAULT_COURSE_RELEASE_SCHEDULE.releaseOrder,
        },
      };
    },
  });
}

export function myLearnProgressQuery(userId?: string) {
  return queryOptions({
    queryKey: ["my-learn-progress", userId],
    enabled: Boolean(userId),
    staleTime: 15_000,
    queryFn: async (): Promise<{
      migrated: boolean;
      progressBySlug: Record<string, CourseProgressRecord>;
    }> => {
      if (!userId) return { migrated: true, progressBySlug: {} };
      const { data, error } = await (supabase as any)
        .from("learn_course_progress")
        .select("*")
        .eq("user_id", userId);

      if (error) {
        if (!isMissingLearnSchema(error)) throw error;
        return { migrated: false, progressBySlug: readLocalProgress(userId) };
      }

      const map: Record<string, CourseProgressRecord> = {};
      for (const row of (data ?? []) as any[]) {
        map[row.course_slug] = {
          courseSlug: row.course_slug,
          completedLessonIds: Array.isArray(row.completed_lesson_ids)
            ? row.completed_lesson_ids
            : [],
          submittedExercises: (row.submitted_exercises ?? {}) as Record<string, string>,
          milestonesCompleted: Number(row.milestones_completed ?? 0),
          assessmentAttempts: Number(row.assessment_attempts ?? 0),
          assessmentScore: row.assessment_score ?? null,
          assessmentPassed: Boolean(row.assessment_passed),
          completedAt: row.completed_at ?? null,
          certificateCode: row.certificate_code ?? null,
          certificateIssuedAt: row.certificate_issued_at ?? null,
        };
      }
      return { migrated: true, progressBySlug: map };
    },
  });
}

export function myCourseEntitlementsQuery(userId?: string) {
  return queryOptions({
    queryKey: ["my-course-entitlements", userId],
    enabled: Boolean(userId),
    staleTime: 20_000,
    queryFn: async (): Promise<{
      migrated: boolean;
      entitlementsBySlug: Record<
        string,
        { grantSource: LearnGrantSource; releasedGrantDot?: number; redeemedGrantDot?: number }
      >;
    }> => {
      if (!userId) return { migrated: true, entitlementsBySlug: {} };
      const { data, error } = await (supabase as any)
        .from("course_entitlements")
        .select("course_slug,grant_source,released_grant_dot,redeemed_grant_dot")
        .eq("user_id", userId);

      if (error) {
        if (!isMissingLearnSchema(error)) throw error;
        return { migrated: false, entitlementsBySlug: {} };
      }

      const map: Record<
        string,
        { grantSource: LearnGrantSource; releasedGrantDot?: number; redeemedGrantDot?: number }
      > = {};
      for (const row of (data ?? []) as any[]) {
        map[row.course_slug] = {
          grantSource: row.grant_source as LearnGrantSource,
          releasedGrantDot: Number(row.released_grant_dot ?? 0),
          redeemedGrantDot: Number(row.redeemed_grant_dot ?? 0),
        };
      }
      return { migrated: true, entitlementsBySlug: map };
    },
  });
}

export function useRecordLessonProgress(userId?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: {
      courseSlug: string;
      lessonId: string;
      exerciseSubmission?: string | undefined;
    }) => {
      if (!userId) throw new Error("Sign in to record learning progress.");
      const { data, error } = await (supabase as any).rpc("submit_learn_lesson_progress", {
        p_course_slug: input.courseSlug,
        p_lesson_id: input.lessonId,
        p_exercise_submission: input.exerciseSubmission ?? null,
      });

      if (error) {
        if (!isMissingLearnSchema(error)) throw error;
        const current = readLocalProgress(userId);
        const existing: CourseProgressRecord = current[input.courseSlug] ?? {
          courseSlug: input.courseSlug,
          completedLessonIds: [],
          submittedExercises: {},
          milestonesCompleted: 0,
          assessmentAttempts: 0,
          assessmentScore: null,
          assessmentPassed: false,
          completedAt: null,
          certificateCode: null,
          certificateIssuedAt: null,
        };
        const lessons = existing.completedLessonIds.includes(input.lessonId)
          ? existing.completedLessonIds
          : [...existing.completedLessonIds, input.lessonId];
        const exercises =
          input.exerciseSubmission && input.exerciseSubmission.trim().length >= 15
            ? { ...existing.submittedExercises, [input.lessonId]: input.exerciseSubmission.trim() }
            : existing.submittedExercises;
        const next: CourseProgressRecord = {
          ...existing,
          completedLessonIds: lessons,
          submittedExercises: exercises,
          milestonesCompleted: lessons.length,
        };
        current[input.courseSlug] = next;
        writeLocalProgress(userId, current);
        return next;
      }
      return data;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-learn-progress", userId] });
    },
  });
}

export function useSubmitCourseAssessment(userId?: string) {
  const qc = useQueryClient();
  const submitAssessmentFn = useServerFn(submitLearnAssessment);
  return useMutation({
    mutationFn: async (input: { courseSlug: string; answers: Record<string, number> }) => {
      if (!userId) throw new Error("Sign in to complete course assessment.");
      return submitAssessmentFn({ data: input });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["my-learn-progress", userId] });
      void qc.invalidateQueries({ queryKey: ["dot-summary", userId] });
    },
  });
}
