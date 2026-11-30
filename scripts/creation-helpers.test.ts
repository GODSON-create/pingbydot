import test from "node:test";
import assert from "node:assert/strict";
import {
  MOMENT_DURATION_OPTIONS,
  MOMENT_OVERLAY_PRESETS,
  SIGNAL_BROADCAST_TYPES,
  SIGNAL_INSTITUTION_OPTIONS,
  getMomentOverlayPreset,
  getPreviewInitials,
  moveCarouselSlide,
  promoteSlideToCover,
  removeCarouselSlide,
  resolvePingSlideLimit,
} from "../src/lib/creation-helpers";

test("moveCarouselSlide reorders slides cleanly without mutating original array", () => {
  const original = ["slide-a", "slide-b", "slide-c", "slide-d"];
  const movedForward = moveCarouselSlide(original, 0, 2);
  assert.deepEqual(movedForward, ["slide-b", "slide-c", "slide-a", "slide-d"]);
  assert.deepEqual(original, ["slide-a", "slide-b", "slide-c", "slide-d"]);

  const movedBack = moveCarouselSlide(original, 3, 1);
  assert.deepEqual(movedBack, ["slide-a", "slide-d", "slide-b", "slide-c"]);

  // Out-of-bounds or no-op returns unchanged copy
  assert.deepEqual(moveCarouselSlide(original, -1, 2), original);
  assert.deepEqual(moveCarouselSlide(original, 1, 99), original);
  assert.deepEqual(moveCarouselSlide(original, 2, 2), original);
});

test("promoteSlideToCover moves selected slide to index 0", () => {
  const slides = ["cover", "second", "third"];
  assert.deepEqual(promoteSlideToCover(slides, 2), ["third", "cover", "second"]);
  assert.deepEqual(promoteSlideToCover(slides, 0), ["cover", "second", "third"]);
});

test("removeCarouselSlide removes slide and maintains valid active index", () => {
  const slides = ["a", "b", "c"];

  // Removing a slide before active shifts active index down by 1
  const r1 = removeCarouselSlide(slides, 0, 2);
  assert.deepEqual(r1.items, ["b", "c"]);
  assert.equal(r1.activeIndex, 1);

  // Removing the last slide when active clamps to the new tail
  const r2 = removeCarouselSlide(slides, 2, 2);
  assert.deepEqual(r2.items, ["a", "b"]);
  assert.equal(r2.activeIndex, 1);

  // Removing the only remaining slide resets to empty + index 0
  const r3 = removeCarouselSlide(["only"], 0, 0);
  assert.deepEqual(r3.items, []);
  assert.equal(r3.activeIndex, 0);
});

test("resolvePingSlideLimit respects centralized carousel entitlement and tier quotas", () => {
  assert.equal(resolvePingSlideLimit({ carouselAllowed: false, tier: "standard" }), 1);
  assert.equal(resolvePingSlideLimit({ carouselAllowed: true, tier: "standard" }), 1);
  assert.equal(resolvePingSlideLimit({ carouselAllowed: true, tier: "builder_plus" }), 6);
  assert.equal(resolvePingSlideLimit({ carouselAllowed: true, tier: "builder_pro" }), 10);
  assert.equal(
    resolvePingSlideLimit({ carouselAllowed: true, tier: "builder_pro", hardMax: 8 }),
    8,
  );
});

test("getPreviewInitials generates clean 1-2 character monograms", () => {
  assert.equal(getPreviewInitials("Lagos Founders Guild"), "LF");
  assert.equal(getPreviewInitials("Stanford"), "ST");
  assert.equal(getPreviewInitials("   ", "H"), "H");
});

test("Moment overlay presets, durations, and Signal types are well-formed", () => {
  assert.ok(MOMENT_OVERLAY_PRESETS.length >= 4);
  assert.equal(getMomentOverlayPreset("gold_editorial").id, "gold_editorial");
  assert.equal(getMomentOverlayPreset("nonexistent").id, "emerald_glass");
  assert.deepEqual(
    MOMENT_DURATION_OPTIONS.map((d) => d.seconds),
    [5, 10, 15],
  );
  assert.ok(SIGNAL_BROADCAST_TYPES.some((t) => t.value === "announcement"));
  assert.ok(SIGNAL_INSTITUTION_OPTIONS.some((t) => t.value === "university"));
});
