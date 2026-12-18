import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  FIRST_IMPRESSION_SLIDES,
  formatAppleAuthError,
  normalizeFirstImpressionPath,
  resolveSwipeDirection,
  shouldHideAppChromeForFirstImpression,
  shouldShowFirstImpressionOnboarding,
  stepOnboardingSlide,
} from "./first-impression";

describe("first-impression onboarding and auth helpers", () => {
  it("defines the exact 3 onboarding screens with required headlines and CTAs", () => {
    assert.equal(FIRST_IMPRESSION_SLIDES.length, 3);
    assert.deepEqual(
      FIRST_IMPRESSION_SLIDES.map((s) => s.title),
      ["Find Your People.", "Conversations That Move You.", "Welcome to Ping."],
    );
    assert.deepEqual(
      FIRST_IMPRESSION_SLIDES.map((s) => s.ctaLabel),
      ["Continue", "Continue", "Get Started"],
    );
  });

  it("shows onboarding only to ready unauthenticated first-time visitors", () => {
    assert.equal(
      shouldShowFirstImpressionOnboarding({
        ready: false,
        isAuthenticated: false,
        hasSeenWelcome: false,
      }),
      false,
    );
    assert.equal(
      shouldShowFirstImpressionOnboarding({
        ready: true,
        isAuthenticated: false,
        hasSeenWelcome: false,
      }),
      true,
    );
    assert.equal(
      shouldShowFirstImpressionOnboarding({
        ready: true,
        isAuthenticated: false,
        hasSeenWelcome: true,
      }),
      false,
    );
    assert.equal(
      shouldShowFirstImpressionOnboarding({
        ready: true,
        isAuthenticated: true,
        hasSeenWelcome: false,
      }),
      false,
    );
  });

  it("hides standard app chrome on auth/welcome routes and first-time unauthenticated entry", () => {
    assert.equal(normalizeFirstImpressionPath("/app/login/"), "/login");
    assert.equal(normalizeFirstImpressionPath("/app"), "/");

    for (const p of ["/login", "/app/login", "/signup", "/forgot-password", "/reset-password", "/welcome"]) {
      assert.equal(
        shouldHideAppChromeForFirstImpression({
          pathname: p,
          isAuthenticated: false,
          hasSeenWelcome: true,
        }),
        true,
        `expected chrome hidden on ${p}`,
      );
    }

    assert.equal(
      shouldHideAppChromeForFirstImpression({
        pathname: "/",
        isAuthenticated: false,
        hasSeenWelcome: false,
      }),
      true,
    );
    assert.equal(
      shouldHideAppChromeForFirstImpression({
        pathname: "/",
        isAuthenticated: false,
        hasSeenWelcome: true,
      }),
      false,
    );
    assert.equal(
      shouldHideAppChromeForFirstImpression({
        pathname: "/",
        isAuthenticated: true,
        hasSeenWelcome: false,
      }),
      false,
    );
    assert.equal(
      shouldHideAppChromeForFirstImpression({
        pathname: "/explore",
        isAuthenticated: false,
        hasSeenWelcome: false,
      }),
      false,
    );
  });

  it("clamps onboarding slide transitions and resolves horizontal swipes cleanly", () => {
    assert.equal(stepOnboardingSlide(0, "prev"), 0);
    assert.equal(stepOnboardingSlide(0, "next"), 1);
    assert.equal(stepOnboardingSlide(1, "next"), 2);
    assert.equal(stepOnboardingSlide(2, "next"), 2);
    assert.equal(stepOnboardingSlide(2, "prev"), 1);
    assert.equal(stepOnboardingSlide(2, "first"), 0);
    assert.equal(stepOnboardingSlide(0, "last"), 2);

    assert.equal(resolveSwipeDirection(-80, 12), "next");
    assert.equal(resolveSwipeDirection(80, -10), "prev");
    assert.equal(resolveSwipeDirection(-20, 5), null);
    assert.equal(resolveSwipeDirection(-60, 90), null);
  });

  it("returns honest setup guidance when Apple OAuth is not enabled", () => {
    const msg = formatAppleAuthError(new Error("Unsupported provider: provider is not enabled"));
    assert.match(msg, /not yet enabled/i);
    assert.match(msg, /Google or email/i);
    assert.equal(formatAppleAuthError(new Error("access_denied")), "Apple sign-in was cancelled.");
  });
});
