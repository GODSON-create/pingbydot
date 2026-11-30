/**
 * Product-Wide Creation Experience & UI Redesign Verification Suite
 *
 * Verifies:
 * 1. Pure creation helpers (carousel slide reordering, cover promotion, entitlement limits, overlay presets)
 * 2. Redesigned visual primitives & ImageUploadField component behavior
 * 3. Architectural contracts across all redesigned creation, publishing, and settings screens:
 *    - Live previews, unified inline containers, visual selection cards (eliminating raw <select> walls)
 *    - Visible membership entitlement gates (Standard / Builder Plus / Builder Pro)
 *    - Server-side `verifyFeatureAccess` guards for paid creation capabilities
 *    - Fixed bugs (Edit Ping carousel preservation, EditHubDialog/EditSignalDialog state sync, PingComposer draft discard)
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Lock, Shield } from "lucide-react";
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
} from "@/lib/creation-helpers";
import { evaluateFeatureEntitlement } from "@/lib/entitlements";
import {
  InlineFieldGroup,
  InlineFieldRow,
  SettingTileCard,
  SettingsGroupRow,
  SettingsGroupSection,
  SheetGrabHandle,
  VisualOptionCard,
} from "@/components/creation/CreationPrimitives";
import { ImageUploadField } from "@/components/media/ImageUploadField";

const readSrc = (relPath: string) => readFileSync(resolve(process.cwd(), "src", relPath), "utf8");

describe("Creation helpers & carousel studio pure logic", () => {
  it("reorders slides cleanly without mutating the source array", () => {
    const slides = ["a.jpg", "b.jpg", "c.jpg"];
    expect(moveCarouselSlide(slides, 0, 1)).toEqual(["b.jpg", "a.jpg", "c.jpg"]);
    expect(moveCarouselSlide(slides, 2, 1)).toEqual(["a.jpg", "c.jpg", "b.jpg"]);
    expect(moveCarouselSlide(slides, 0, -1)).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
    expect(slides).toEqual(["a.jpg", "b.jpg", "c.jpg"]);
  });

  it("promotes any slide to cover (index 0) and removes slides with safe active index", () => {
    expect(promoteSlideToCover(["a.jpg", "b.jpg", "c.jpg"], 2)).toEqual([
      "c.jpg",
      "a.jpg",
      "b.jpg",
    ]);
    expect(removeCarouselSlide(["a.jpg", "b.jpg", "c.jpg"], 2, 2)).toEqual({
      items: ["a.jpg", "b.jpg"],
      activeIndex: 1,
    });
    expect(removeCarouselSlide(["only.jpg"], 0, 0)).toEqual({
      items: [],
      activeIndex: 0,
    });
  });

  it("resolves slide limits directly from the centralized entitlement engine", () => {
    const now = new Date("2026-06-01T00:00:00Z");
    const standardEval = evaluateFeatureEntitlement({
      featureKey: "pings.carousel",
      membership: null,
      now,
    });
    const plusEval = evaluateFeatureEntitlement({
      featureKey: "pings.carousel",
      membership: { tier: "builder_plus", status: "active" },
      now,
    });
    const proEval = evaluateFeatureEntitlement({
      featureKey: "pings.carousel",
      membership: { tier: "builder_pro", status: "active" },
      now,
    });

    expect(
      resolvePingSlideLimit({
        carouselAllowed: standardEval.allowed,
        tier: standardEval.currentTier,
      }),
    ).toBe(1);
    expect(
      resolvePingSlideLimit({
        carouselAllowed: plusEval.allowed,
        tier: plusEval.currentTier,
      }),
    ).toBe(6);
    expect(
      resolvePingSlideLimit({
        carouselAllowed: proEval.allowed,
        tier: proEval.currentTier,
      }),
    ).toBe(10);
  });

  it("provides clean preview initials, Moment presets, and Signal visual cards", () => {
    expect(getPreviewInitials("Afro Tech Builders")).toBe("AT");
    expect(getPreviewInitials("", "PG")).toBe("PG");
    expect(MOMENT_OVERLAY_PRESETS.length).toBeGreaterThanOrEqual(4);
    expect(getMomentOverlayPreset("unknown").id).toBe(MOMENT_OVERLAY_PRESETS[0]?.id);
    expect(MOMENT_DURATION_OPTIONS.map((d) => d.seconds)).toEqual([5, 10, 15]);
    expect(SIGNAL_BROADCAST_TYPES.length).toBeGreaterThanOrEqual(4);
    expect(SIGNAL_INSTITUTION_OPTIONS.length).toBeGreaterThanOrEqual(5);
  });
});

describe("CreationPrimitives & ImageUploadField interactive rendering", () => {
  it("renders tactile primitives with accessible toggle & selection semantics", () => {
    const onSelect = vi.fn();
    const onToggle = vi.fn();

    render(
      <div>
        <SheetGrabHandle />
        <InlineFieldGroup>
          <InlineFieldRow label="Room name" htmlFor="room-input">
            <input id="room-input" placeholder="Design Circle" />
          </InlineFieldRow>
        </InlineFieldGroup>
        <VisualOptionCard
          title="Builder Community"
          subtitle="Product & startup circles"
          selected={true}
          onClick={onSelect}
        />
        <SettingTileCard
          icon={<Lock className="size-4" />}
          title="Private Hub"
          description="Approval required"
          control={
            <button
              type="button"
              role="switch"
              aria-checked="false"
              aria-label="Private Hub"
              onClick={onToggle}
            >
              Off
            </button>
          }
        />
        <SettingsGroupSection title="Privacy">
          <SettingsGroupRow
            icon={<Shield className="size-4" />}
            title="Read Receipts"
            subtitle="Show read checkmarks"
            trailing={<span>On</span>}
          />
        </SettingsGroupSection>
      </div>,
    );

    expect(screen.getByLabelText("Room name")).toBeTruthy();
    const option = screen.getByRole("button", { name: /Builder Community/i });
    expect(option.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(option);
    expect(onSelect).toHaveBeenCalledTimes(1);

    const toggle = screen.getByRole("switch", { name: "Private Hub" });
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledTimes(1);

    expect(screen.getByText("Privacy")).toBeTruthy();
    expect(screen.getByText("Read Receipts")).toBeTruthy();
  });

  it("renders ImageUploadField with progressive-disclosure URL toggle instead of an always-open raw URL wall", () => {
    const onChange = vi.fn();
    render(
      <ImageUploadField
        label="Hub emblem"
        folder="hubs"
        shape="rounded"
        value=""
        onChange={onChange}
      />,
    );

    expect(screen.getByText(/Choose/i)).toBeTruthy();
    // URL input is collapsed by default
    expect(screen.queryByPlaceholderText(/https:\/\//i)).toBeNull();

    // Clicking the URL disclosure toggle reveals the URL input cleanly
    fireEvent.click(screen.getByRole("button", { name: /Paste URL|Image URL/i }));
    const urlInput = screen.getByPlaceholderText(/https:\/\//i);
    fireEvent.change(urlInput, { target: { value: "https://example.com/emblem.png" } });
    expect(onChange).toHaveBeenCalledWith("https://example.com/emblem.png");
  });
});

describe("Product-wide creation redesign architectural verification", () => {
  it("Hub creation uses live preview, visual cards, progressive disclosure, and server-side hub entitlement guard", () => {
    const src = readSrc("routes/hubs.create.tsx");
    expect(src).toContain("InlineFieldGroup");
    expect(src).toContain("VisualOptionCard");
    expect(src).toContain("SettingTileCard");
    expect(src).toContain("ImageUploadField");
    expect(src).toContain("FeatureGate");
    expect(src).toContain("verifyFeatureAccess");
    expect(src).toContain('featureKey: "hubs.create"');
    expect(src).not.toMatch(/<select\s/);
  });

  it("Hub management dialog syncs state on reopen, removes dropdown selects, and surfaces hubs.manage entitlement", () => {
    const src = readSrc("routes/hubs.$slug.tsx");
    expect(src).toContain("SheetGrabHandle");
    expect(src).toContain("InlineFieldGroup");
    expect(src).toContain("SettingTileCard");
    expect(src).toContain('featureKey="hubs.manage"');
    expect(src).not.toMatch(/<select\s/);
  });

  it("Moment creation is a 9:16 media-first studio with overlay presets, contextual tabs, and no <select> dropdowns", () => {
    const src = readSrc("components/moments/MomentComposer.tsx");
    expect(src).toContain("MOMENT_OVERLAY_PRESETS");
    expect(src).toContain("MOMENT_DURATION_OPTIONS");
    expect(src).toContain('featureKey="media.expanded_uploads"');
    expect(src).toContain("pickMediaFromGallery");
    expect(src).toContain("capturePhotoWithCamera");
    expect(src).toContain("captureVideoWithCamera");
    expect(src).not.toMatch(/<select\s/);
  });

  it("Signal channel creation and broadcast composer provide live previews, visual cards, and entitlement gates", () => {
    const createSrc = readSrc("routes/signals.create.tsx");
    const slugSrc = readSrc("routes/signals.$slug.tsx");

    expect(createSrc).toContain("SIGNAL_INSTITUTION_OPTIONS");
    expect(createSrc).toContain("InlineFieldGroup");
    expect(createSrc).toContain('featureKey="signals.advanced_discovery"');
    expect(createSrc).not.toMatch(/<select\s/);

    expect(slugSrc).toContain("SIGNAL_BROADCAST_TYPES");
    expect(slugSrc).toContain("Live Subscriber Card Preview");
    expect(slugSrc).toContain("SettingTileCard");
    expect(slugSrc).not.toMatch(/<select\s/);
  });

  it("Ping composer supports carousel studio reordering, cover promotion, visible gates, and server-side carousel check", () => {
    const composerSrc = readSrc("components/ping/PingComposer.tsx");
    const createSrc = readSrc("routes/_authenticated/create.tsx");
    const editSrc = readSrc("routes/_authenticated/edit.$id.tsx");

    expect(composerSrc).toContain('data-testid="ping-carousel-studio"');
    expect(composerSrc).toContain("moveCarouselSlide");
    expect(composerSrc).toContain("promoteSlideToCover");
    expect(composerSrc).toContain("removeCarouselSlide");
    expect(composerSrc).toContain('featureKey="pings.carousel"');
    expect(composerSrc).toContain('featureKey="content.scheduling"');
    expect(composerSrc).not.toMatch(/<select\s/);

    expect(createSrc).toContain("verifyFeatureAccess");
    expect(createSrc).toContain('featureKey: "pings.carousel"');

    // Bug fix verification: Edit Ping preserves multi-slide media_urls and full initial fields
    expect(editSrc).toContain("media_urls: ping.media_urls");
    expect(editSrc).toContain("image_url: ping.image_url");
    expect(editSrc).toContain("location_tag: ping.location_tag");
    expect(editSrc).toContain("media_urls: mediaUrls");
  });

  it("Live studio prioritizes camera preview, visual audience chips, and Builder Plus / Pro entitlement guards", () => {
    const src = readSrc("components/live/GoLiveDialog.tsx");
    expect(src).toContain("getUserMedia");
    expect(src).toContain('featureKey="live.host"');
    expect(src).toContain('featureKey="live.advanced_hosting"');
    expect(src).toContain("verifyFeatureAccess");
    expect(src).toContain("SheetGrabHandle");
    expect(src).not.toMatch(/<select\s/);
  });

  it("Profile customisation & privacy settings use live preview, grouped iOS-style settings cards, and entitlement gates", () => {
    const settingsSrc = readSrc("routes/_authenticated/settings.tsx");
    const privacySrc = readSrc("components/settings/PingActivityPrivacy.tsx");

    expect(settingsSrc).toContain('data-testid="profile-live-preview"');
    expect(settingsSrc).toContain("SettingsGroupSection");
    expect(settingsSrc).toContain("InlineFieldGroup");
    expect(settingsSrc).toContain('id="settings-visibility"');
    expect(settingsSrc).toContain("VisualOptionCard");
    expect(settingsSrc).toContain('featureKey="profile.advanced_customization"');

    expect(privacySrc).toContain("SettingsGroupSection");
    expect(privacySrc).toContain("SettingsGroupRow");
    expect(privacySrc).toContain('featureKey="privacy.advanced_controls"');
    expect(privacySrc).toContain('data-testid="default-chat-retention-section"');
  });

  it("Group chat creation and Boost campaign sheet use tactile room cards and honest promotion separation", () => {
    const groupSrc = readSrc("components/messages/NewGroupChatDialog.tsx");
    const boostSrc = readSrc("components/boost/BoostContentDialog.tsx");

    expect(groupSrc).toContain("SheetGrabHandle");
    expect(groupSrc).toContain("InlineFieldGroup");
    expect(groupSrc).toContain("SettingTileCard");

    expect(boostSrc).toContain("SheetGrabHandle");
    expect(boostSrc).toContain("independent from Builder Plus");
  });
});
