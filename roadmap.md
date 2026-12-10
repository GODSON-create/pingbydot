# Launch repair

- [ ] Admin first: locked roles, manual owner bootstrap, verified admin dashboard, moderation audit and paginated management.
- [ ] Produce owner/admin/non-admin QA report with verified checks and explicit blockers.
- [x] Official logo preparation: inspect assets, connect reusable navigation/artwork slots with text fallback, verify sharing without publishing.
- [ ] Official logo placement and logo-derived favicon: blocked until the user supplies authentic PNG/SVG artwork; actual logo aspect ratio and light/dark contrast require that asset.
- [x] Sharing follow-up QA: validate PNG exports, SSR metadata, public URLs, mobile fallbacks and cache responses; fix scoped bugs without publishing.
- [x] Rich sharing: branded card preview, PNG export, native/file/link sharing and public per-Ping social images.
- [x] Verify rich sharing cases and document deployment limitations without publishing.
- [ ] Restore Data API permissions without changing owner-only write policies.
- [ ] Repair Explore, Ping details, public share rendering and error handling.
- [ ] Repair signup/login and verify authenticated publishing.
- [ ] Run tests, browser checks, schema/security checks and report unverified launch risks.

# Selected security findings

- [x] Restrict profiles, likes, comment likes and follows to owners or visible public activity.
- [x] Restrict media-object reads to the authenticated owner and verify cross-user denial.
- [x] Re-scan selected findings and add PostgreSQL RLS regression tests.
- [ ] Restore public Moment media through an explicitly approved, non-broad access path; one existing public Moment currently references the private media bucket.

# Preview typecheck repair

- [x] Fix all current preview typecheck errors and verify a clean result.

# Scoped security fixes

- [x] Keep Ping Learn lesson content and answer keys out of the public app bundle; gate delivery by course entitlement.
- [ ] Revoke the legacy Signal publisher permission bypass; blocked until migration history can be repaired without running the unrelated Clips storage change that makes its bucket public.
- [x] Fix eight selected security findings with server-side plan, rights, role, counter, and verification checks; add focused regression tests and update their scan statuses.
- [ ] Resolve removed-member DM media-link access; waiting for the user's choice between per-read authorization and a one-minute link lifetime.

# Ping V2 (Connections and mobile navigation resumed; other modules out of scope)

- [x] Day 1: SEO metadata, JSON-LD, sitemap.xml, robots.txt, logo integration points (official logo still pending).
- [ ] Official logo install: blocked until the approved PNG/SVG is uploaded.
- [ ] Finish Connections editor and public links: four independent platforms, public visibility, one primary, validation and destination previews; preserve private numbers under RLS. No tracking or bookmarks.
- [ ] Verify Connections permissions, rendering, phone navigation/action sheets and gesture boundaries; run available checks and report exact blockers without publishing.

## Brand line and initial account setup

- [ ] Replace the opening-screen line with the approved P-I-N-G sentence.
- [ ] Confirm @iamdumvictor1's Platform Owner access and grant Builder Pro with no expiry.
- [ ] Give @pingbydot administrator access with a recorded appointment.

# Paystack integration (approved, no production migrations)

- [x] Inspect repository, live RPCs, pricing discrepancies and payment safeguards.
- [x] Link test-mode Paystack through the supported secure connection flow.
- [ ] Build authenticated checkout, verification, webhook, recurring and admin paths with fail-closed readiness.
- [ ] Prepare unapplied forward-only SQL and isolated regression tests; preserve the shared production database.
- [ ] Validate focused tests, preview diagnostics and authenticated unavailable-state/readback flows.
- [ ] Confirm final Credit packages/redemption and recurring/refund policies; blocked on human answers.
- [ ] Activate modern webhook signing and real sandbox checks; blocked on signing secret and isolated schema authorization.
