import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  getEntitledLearnCourseContent,
  getLearnCourseCatalog,
  getPrivateLearnCourse,
  gradePrivateLearnAssessment,
  isLearnEntitlementAccessible,
  type LearnCourseEntitlementState,
} from "@/lib/learn-courses.server";
import { z } from "zod";

type SyncedLearnEntitlement = LearnCourseEntitlementState & {
  course_slug: string;
};

function parseSyncedEntitlements(value: unknown): SyncedLearnEntitlement[] {
  if (!value || typeof value !== "object" || !("entitlements" in value)) return [];
  const entitlements = value.entitlements;
  if (!Array.isArray(entitlements)) return [];
  return entitlements.filter(
    (row): row is SyncedLearnEntitlement =>
      Boolean(row) &&
      typeof row === "object" &&
      "course_slug" in row &&
      typeof row.course_slug === "string" &&
      "access_status" in row &&
      typeof row.access_status === "string" &&
      "expires_at" in row &&
      (typeof row.expires_at === "string" || row.expires_at === null),
  );
}

export const getMyLearnCourseBundle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.rpc("sync_my_learn_entitlements");
    if (error) throw new Error("Could not verify access to learning content.");

    return {
      catalog: getLearnCourseCatalog(),
      courses: getEntitledLearnCourseContent(parseSyncedEntitlements(data)),
    };
  });

const assessmentSchema = z.object({
  courseSlug: z.string().regex(/^[a-z0-9-]{1,60}$/),
  answers: z.record(z.string(), z.number().int().min(0).max(10)),
});

export const submitLearnAssessment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => assessmentSchema.parse(input))
  .handler(async ({ context, data }) => {
    const course = getPrivateLearnCourse(data.courseSlug);
    if (!course) throw new Error("Course not found.");

    const { data: entitlementData, error: entitlementError } = await context.supabase.rpc(
      "sync_my_learn_entitlements",
    );
    if (entitlementError) throw new Error("Could not verify access to this course.");
    const entitled = parseSyncedEntitlements(entitlementData).some(
      (row) => row.course_slug === data.courseSlug && isLearnEntitlementAccessible(row),
    );
    if (!entitled) throw new Error("This course is not included with your current membership.");

    const { data: progress, error: progressError } = await context.supabase
      .from("learn_course_progress")
      .select("completed_lesson_ids,submitted_exercises")
      .eq("user_id", context.userId)
      .eq("course_slug", data.courseSlug)
      .maybeSingle();
    if (progressError) throw new Error("Could not verify course progress.");
    if (!progress) {
      throw new Error("Complete the course lessons and exercises before taking the assessment.");
    }

    const completedLessonIds = new Set(progress.completed_lesson_ids ?? []);
    const missingLessons = course.lessons.some((lesson) => !completedLessonIds.has(lesson.id));
    const exerciseSubmissions = (progress.submitted_exercises ?? {}) as Record<string, unknown>;
    const missingExercises = course.lessons.some((lesson) => {
      if (!lesson.hasExercise) return false;
      const submission = exerciseSubmissions[lesson.id];
      return typeof submission !== "string" || submission.trim().length < 15;
    });
    if (missingLessons || missingExercises) {
      throw new Error("Complete the course lessons and exercises before taking the assessment.");
    }

    const score = gradePrivateLearnAssessment(data.courseSlug, data.answers);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: resultData, error: submitError } = await (supabaseAdmin as any).rpc(
      "submit_learn_assessment_for_user",
      {
        p_user_id: context.userId,
        p_course_slug: data.courseSlug,
        p_score: score,
      },
    );
    if (submitError) throw new Error("Assessment submission failed.");

    const result = resultData as {
      passed?: boolean;
      progress?: { certificate_code?: string | null };
      grant_dot_released?: number;
    } | null;

    if (result?.passed) {
      try {
        await context.supabase.rpc("sync_my_learn_entitlements");
      } catch {
        // Non-blocking entitlement sync
      }
    }

    return {
      passed: Boolean(result?.passed),
      score,
      certificateCode: result?.progress?.certificate_code ?? null,
      grantDotReleased: Number(result?.grant_dot_released ?? 0),
    };
  });
