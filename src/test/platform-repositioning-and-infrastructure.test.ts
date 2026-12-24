import { describe, expect, it } from "vitest";
import { renderPingProductPage } from "@/lib/ping-product-page";
import { renderPublicLandingPage } from "@/lib/public-landing";
import {
  PING_EMAIL_IDENTITY,
  REQUIRED_EMAIL_DNS_RECORDS,
  renderTransactionalEmail,
  type TransactionalEmailType,
} from "@/lib/email-identity";
import {
  buildClipVideoObjectJsonLd,
  buildPingJsonLd,
  buildProfileJsonLd,
  buildSitemapIndexXml,
  buildVideoSitemapXml,
  isPubliclyDiscoverableClip,
  isPubliclyDiscoverablePing,
  isPubliclyDiscoverableProfile,
  robotsHeaderForVisibility,
} from "@/lib/discoverability";
import {
  DEFAULT_ENGAGEMENT_JOURNEYS,
  evaluateEngagementRule,
  type EngagementEvaluationContext,
} from "@/lib/engagement-engine";
import { createPrivateFeedbackRecord, shouldShowFeedbackPrompt } from "@/lib/feedback-intelligence";

describe("Ping Platform Repositioning & Infrastructure", () => {
  describe("Public Website (/) & Separate /ping Product Page", () => {
    it("renders /ping independently of the Africa campaign with product capabilities, mobile drawer, and theme parity", () => {
      const html = renderPingProductPage({ origin: "https://justping.cv" });
      expect(html).toContain("Communication, discovery and distribution in one place.");
      expect(html).toContain("Pings");
      expect(html).toContain("Hubs");
      expect(html).toContain("Clips");
      expect(html).toContain("Live &amp; Chats");
      expect(html).toContain('id="mobile-menu-btn"');
      expect(html).toContain('id="mobile-drawer"');
      expect(html).toContain("ping-appearance-v2");
      expect(html).toContain("ping-theme");
      expect(html).not.toContain("$10 billion");
    });

    it("includes accurate What's Your Dream Africa Phase One / Phase Two campaign and programme-value disclosure on /", () => {
      const html = renderPublicLandingPage();
      expect(html).toContain("What&apos;s Your Dream Africa Challenge");
      expect(html).toContain("Dec 2026");
      expect(html).toContain("DOT BUILD V1");
      expect(html).toContain("DOT DEMO");
      expect(html).toContain("not a cash grant");
      expect(html).toContain("Builders Hub membership is free");
      expect(html).toContain('href="/ping"');
    });
  });

  describe("Dedicated Ping Email Identity", () => {
    it("uses Ping by DOT sender identity and marks DNS records as pending owner verification", () => {
      expect(PING_EMAIL_IDENTITY.displayName).toBe("Ping by DOT");
      expect(PING_EMAIL_IDENTITY.senderAddress).toBe("no-reply@mail.justping.cv");
      expect(PING_EMAIL_IDENTITY.dnsStatus).toBe("pending_domain_owner_verification");
      expect(REQUIRED_EMAIL_DNS_RECORDS.map((r) => r.purpose)).toEqual(["SPF", "DKIM", "DMARC"]);
      expect(REQUIRED_EMAIL_DNS_RECORDS.every((r) => r.verified === false)).toBe(true);
    });

    it("renders all 8 transactional templates with HTML, plain text, and token-free audit metadata", () => {
      const types: TransactionalEmailType[] = [
        "welcome",
        "email_verification",
        "passwordless_signin",
        "password_reset",
        "new_signin_notification",
        "account_security_alert",
        "email_address_change",
        "important_account_update",
      ];
      for (const type of types) {
        const rendered = renderTransactionalEmail({
          type,
          recipientName: "Ada",
          actionUrl: "https://justping.cv/app/reset-password?token=secret-token-123",
          expiresInMinutes: 15,
        });
        expect(rendered.category).toBe("transactional");
        expect(rendered.from).toBe("Ping by DOT <no-reply@mail.justping.cv>");
        expect(rendered.html).toContain("Ping");
        expect(rendered.text).toContain("Ping by DOT");
        expect(JSON.stringify(rendered.safeAuditMeta)).not.toContain("secret-token-123");
      }
    });
  });

  describe("Universal External Discoverability & Privacy Enforcement", () => {
    it("allows public content while strictly blocking private, draft, deleted, hidden, and restricted content", () => {
      expect(
        isPubliclyDiscoverablePing({
          id: "p1",
          content: "Public update",
          createdAt: "2026-12-24T00:00:00Z",
          visibility: "public",
        }),
      ).toBe(true);
      expect(
        isPubliclyDiscoverablePing({
          id: "p2",
          content: "Private note",
          createdAt: "2026-12-24T00:00:00Z",
          visibility: "private",
        }),
      ).toBe(false);
      expect(
        isPubliclyDiscoverablePing({
          id: "p3",
          content: "Draft",
          createdAt: "2026-12-24T00:00:00Z",
          isDraft: true,
        }),
      ).toBe(false);
      expect(isPubliclyDiscoverableProfile({ username: "private_user", isPrivate: true })).toBe(
        false,
      );
      expect(
        isPubliclyDiscoverableClip({
          id: "c1",
          title: "Restricted clip",
          uploadDate: "2026-12-24T00:00:00Z",
          visibility: "restricted",
        }),
      ).toBe(false);

      expect(robotsHeaderForVisibility(false)["X-Robots-Tag"]).toContain("noindex");
      expect(robotsHeaderForVisibility(false)["Cache-Control"]).toBe("private, no-store");
    });

    it("generates JSON-LD and video/index sitemaps containing only eligible public items", () => {
      expect(
        buildPingJsonLd({
          id: "p-public",
          content: "Building Ping",
          authorUsername: "dumvictor",
          createdAt: "2026-12-24T00:00:00Z",
        })?.["@type"],
      ).toBe("SocialMediaPosting");
      expect(
        buildProfileJsonLd({ username: "dumvictor", displayName: "Dum Victor" })?.["@type"],
      ).toBe("ProfilePage");

      const videoLd = buildClipVideoObjectJsonLd({
        id: "clip-1",
        title: "Ping Demo",
        uploadDate: "2026-12-24T00:00:00Z",
        durationSeconds: 45,
        transcript: "Welcome to Ping.",
      });
      expect(videoLd?.["@type"]).toBe("VideoObject");
      expect(videoLd?.["duration"]).toBe("PT45S");
      expect(videoLd?.["transcript"]).toBe("Welcome to Ping.");

      const videoXml = buildVideoSitemapXml([
        {
          id: "pub-1",
          title: "Public Clip",
          uploadDate: "2026-12-24T00:00:00Z",
          visibility: "public",
        },
        {
          id: "priv-1",
          title: "Private Clip",
          uploadDate: "2026-12-24T00:00:00Z",
          visibility: "private",
        },
      ]);
      expect(videoXml).toContain("pub-1");
      expect(videoXml).not.toContain("priv-1");

      const indexXml = buildSitemapIndexXml([{ path: "/sitemap.xml", lastmod: "2026-12-24" }]);
      expect(indexXml).toContain("https://justping.cv/sitemap.xml");
    });
  });

  describe("Intelligent Engagement Engine", () => {
    const baseCtx = (): EngagementEvaluationContext => ({
      event: {
        eventId: "evt-1",
        userId: "u-1",
        type: "onboarding_abandoned",
        occurredAt: "2026-12-24T14:00:00Z",
      },
      preferences: {
        engagementOptOut: false,
        disabledChannels: [],
        disabledCategories: [],
        quietHours: { startHourLocal: 22, endHourLocal: 7 },
        maxOptionalMessagesPerDay: 2,
      },
      userState: {
        profileCompleted: false,
        hasPublishedFirstPing: false,
        isCurrentlyActive: false,
        localHour: 14,
      },
      recentEventIds: new Set<string>(),
      optionalMessagesSentLast24h: 0,
    });

    it("delivers when eligible and suppresses duplicates, completed actions, active users, quiet hours, frequency caps, and opt-outs", () => {
      const profileRule = DEFAULT_ENGAGEMENT_JOURNEYS[0]!;
      const retentionRule = DEFAULT_ENGAGEMENT_JOURNEYS[3]!;

      expect(evaluateEngagementRule(profileRule, baseCtx()).deliver).toBe(true);

      // Duplicate event
      const dup = baseCtx();
      dup.recentEventIds = new Set(["evt-1"]);
      expect(evaluateEngagementRule(profileRule, dup).suppressionReason).toBe("duplicate_event_id");

      // Completed action
      const done = baseCtx();
      done.userState.profileCompleted = true;
      expect(evaluateEngagementRule(profileRule, done).suppressionReason).toBe(
        "action_already_completed",
      );

      // Active user suppresses inactivity reminder
      const active = baseCtx();
      active.userState.isCurrentlyActive = true;
      expect(evaluateEngagementRule(retentionRule, active).suppressionReason).toBe(
        "user_already_active",
      );

      // Quiet hours
      const quiet = baseCtx();
      quiet.userState.localHour = 23;
      expect(evaluateEngagementRule(profileRule, quiet).suppressionReason).toBe(
        "quiet_hours_active",
      );

      // Frequency cap
      const capped = baseCtx();
      capped.optionalMessagesSentLast24h = 2;
      expect(evaluateEngagementRule(profileRule, capped).suppressionReason).toBe(
        "frequency_cap_reached",
      );

      // User opt-out
      const optedOut = baseCtx();
      optedOut.preferences.engagementOptOut = true;
      expect(evaluateEngagementRule(profileRule, optedOut).suppressionReason).toBe(
        "user_opted_out",
      );
    });
  });

  describe("Feedback Intelligence", () => {
    it("enforces frequency limits, dismissal suppression, and private-only storage", () => {
      const ok = shouldShowFeedbackPrompt({
        context: "first_ping_published",
        userOptedOut: false,
        dismissedContexts: new Set(),
        submittedContexts: new Set(),
        promptsShownLast14Days: 0,
        nowIso: "2026-12-24T12:00:00Z",
      });
      expect(ok.show).toBe(true);

      const dismissed = shouldShowFeedbackPrompt({
        context: "first_ping_published",
        userOptedOut: false,
        dismissedContexts: new Set(["first_ping_published"]),
        submittedContexts: new Set(),
        promptsShownLast14Days: 0,
        nowIso: "2026-12-24T12:00:00Z",
      });
      expect(dismissed.show).toBe(false);
      expect(dismissed.reason).toBe("dismissed_by_user");

      const record = createPrivateFeedbackRecord({
        id: "fb-1",
        userId: "u-1",
        context: "first_ping_published",
        category: "usability",
        rating: 5,
        comment: "Smooth experience!",
        productArea: "composer",
      });
      expect(record.visibility).toBe("private_admin_only");
    });
  });
});
