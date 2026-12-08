import { describe, expect, it } from "vitest";
import {
  getClientLearnCourse,
  getEntitledLearnCourseContent,
  getLearnCourseCatalog,
  getPrivateLearnCourse,
  gradePrivateLearnAssessment,
  isLearnEntitlementAccessible,
} from "@/lib/learn-courses.server";

describe("Ping Learn protected course content", () => {
  it("keeps full lessons and assessment keys out of the public catalog and client payload", () => {
    const catalog = getLearnCourseCatalog();
    expect(catalog).toHaveLength(10);
    expect(catalog.every((course) => !("lessons" in course))).toBe(true);
    expect(catalog.every((course) => !("assessmentQuestions" in course))).toBe(true);

    const course = getClientLearnCourse("leapfrog");
    expect(course?.lessons).toHaveLength(7);
    expect(course?.assessmentQuestions.every((question) => !("correctIndex" in question))).toBe(
      true,
    );
  });

  it("returns lesson content only for active, unexpired or completed-retained entitlements", () => {
    const now = Date.parse("2026-12-08T16:00:00.000Z");
    const active = {
      course_slug: "leapfrog",
      access_status: "active",
      expires_at: "2026-12-09T16:00:00.000Z",
    };
    const expired = { ...active, expires_at: "2026-12-07T16:00:00.000Z" };
    const completed = { ...expired, access_status: "completed_retained" };
    const paused = { ...active, access_status: "paused_expired" };

    expect(isLearnEntitlementAccessible(active, now)).toBe(true);
    expect(isLearnEntitlementAccessible(expired, now)).toBe(false);
    expect(isLearnEntitlementAccessible(completed, now)).toBe(true);
    expect(isLearnEntitlementAccessible(paused, now)).toBe(false);
    expect(getEntitledLearnCourseContent([expired, paused], now)).toEqual([]);
    expect(getEntitledLearnCourseContent([active], now)).toHaveLength(1);
  });

  it("grades answers against the server-only answer key and rejects incomplete answers", () => {
    const course = getPrivateLearnCourse("leapfrog");
    expect(course).toBeDefined();
    if (!course) return;

    const correctAnswers = Object.fromEntries(
      course.assessmentQuestions.map((question) => [question.id, question.correctIndex]),
    );
    expect(gradePrivateLearnAssessment(course.slug, correctAnswers)).toBe(100);
    expect(() => gradePrivateLearnAssessment(course.slug, {})).toThrow(
      "Answer every assessment question.",
    );
  });
});
