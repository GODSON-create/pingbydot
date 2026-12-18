import { SITE_NAME, SITE_ORIGIN, appPath, siteUrl } from "./site";

const PUBLIC_ANDROID_RELEASE = {
  version: "1.0.0",
  channel: "v1.0.0-b1",
  appId: "app.lovable.pingbydot",
  minAndroid: "Android 7.0+ (API 24)",
  sizeLabel: "6.43 MB",
  downloadUrl:
    "https://godson-create.github.io/pingbydot/downloads/ping-by-dot-v1.0.0-b1-release.apk",
  sha256: "26d2b9b9869f61802a24543576894503cfbafcfd1792df2334d3c717ff0aaa8b",
  signingCertSha256:
    "30:0E:9C:6A:38:F6:A8:83:B0:95:71:A5:2F:5E:D3:65:F3:50:AB:55:68:B6:AA:14:B7:7B:84:5F:E8:19:B5:E5",
} as const;

export interface PublicLandingOptions {
  origin?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Renders the redesigned public Ping by DOT introduction website served at `https://justping.cv/`.
 * Features a bold deep-emerald editorial hero with floating social cards, a structured white feature
 * band, an interactive realistic current Ping app preview (Explore, Inbox, Hubs, Profile), and
 * honest Android / iOS PWA / Web installation cards.
 */
export function renderPublicLandingPage(options: PublicLandingOptions = {}): string {
  const canonicalOrigin = options.origin || SITE_ORIGIN;
  const canonicalUrl = new URL("/", canonicalOrigin).href;
  const logoUrl = siteUrl("/brand/ping-logo.svg");
  const appHomeHref = appPath("/");
  const exploreHref = appPath("/explore");
  const loginHref = appPath("/login");
  const signupHref = appPath("/signup");
  const chatsHref = appPath("/chats");
  const profileHref = appPath("/profile");
  const settingsHref = appPath("/settings");
  const downloadHref = appPath("/download");
  const privacyHref = appPath("/privacy");
  const termsHref = appPath("/terms");

  const structuredData = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${canonicalOrigin}/#organization`,
        name: SITE_NAME,
        url: canonicalUrl,
        logo: logoUrl,
      },
      {
        "@type": "WebSite",
        "@id": `${canonicalOrigin}/#website`,
        name: SITE_NAME,
        url: canonicalUrl,
        description:
          "Ping by DOT — your people, your ideas, your next move. Discover Hubs, publish Pings, connect in Chats and Moments, and use Ping on web, Android, or iOS (PWA).",
        publisher: { "@id": `${canonicalOrigin}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        name: SITE_NAME,
        applicationCategory: "SocialNetworkingApplication",
        operatingSystem: "Web, Android, iOS (PWA)",
        url: new URL(appHomeHref, canonicalOrigin).href,
        offers: {
          "@type": "Offer",
          price: "0",
          priceCurrency: "USD",
        },
      },
    ],
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Ping by DOT — Your People. Your Ideas. Your Next Move.</title>
  <meta name="description" content="Discover active communities, share Pings, message in real time, and build meaningful connections on Ping by DOT." />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="theme-color" content="#0D3428" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:title" content="Ping by DOT — Your People. Your Ideas. Your Next Move." />
  <meta property="og:description" content="Find your communities, publish Pings, and connect directly across Chats, Hubs, and Moments." />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Ping by DOT — Your People. Your Ideas. Your Next Move." />
  <meta name="twitter:description" content="Your people, your ideas, your next move. Join Ping today." />
  <link rel="icon" type="image/svg+xml" href="/brand/ping-icon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${structuredData}</script>
  <style>
    :root {
      --emerald-950: #08231b;
      --emerald-900: #0d3428;
      --emerald-800: #134737;
      --emerald-600: #169956;
      --lime: #c7f36b;
      --lime-hover: #d7f88d;
      --gold: #d8b66a;
      --paper: #fdfefd;
      --soft: #f3f6f4;
      --ink: #0f1b16;
      --muted: #52645d;
      --line: rgba(15, 27, 22, 0.1);
      --display: "Bricolage Grotesque", system-ui, -apple-system, sans-serif;
      --sans: "Hanken Grotesk", system-ui, -apple-system, sans-serif;
    }

    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; overflow-x: hidden; }
    body {
      margin: 0;
      font-family: var(--sans);
      color: var(--ink);
      background: var(--emerald-950);
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
      max-width: 100vw;
    }

    a { color: inherit; text-decoration: none; }
    button { font-family: inherit; }

    .page-frame {
      max-width: 1360px;
      margin: 0 auto;
      padding: 16px 16px 28px;
    }

    /* HERO CANVAS — Reference 5 deep brand color rounded stage */
    .hero-stage {
      position: relative;
      overflow: hidden;
      border-radius: 36px 36px 0 0;
      background:
        radial-gradient(circle at 82% 16%, rgba(199, 243, 107, 0.2), transparent 36%),
        radial-gradient(circle at 12% 76%, rgba(216, 182, 106, 0.14), transparent 40%),
        linear-gradient(155deg, #0d3428 0%, #124837 52%, #0b2c22 100%);
      color: #fff;
      padding: 22px 24px 88px;
    }

    .hero-grid-bg {
      position: absolute;
      inset: 0;
      background-image:
        linear-gradient(rgba(255, 255, 255, 0.055) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.055) 1px, transparent 1px);
      background-size: 48px 48px;
      pointer-events: none;
    }

    /* TOP 3-ZONE NAVIGATION */
    .topbar {
      position: relative;
      z-index: 20;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      max-width: 1180px;
      margin: 0 auto;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-family: var(--display);
      font-weight: 800;
      font-size: 1.25rem;
      letter-spacing: -0.02em;
    }

    .brand-mark {
      width: 36px;
      height: 36px;
      border-radius: 11px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.2);
      overflow: hidden;
    }

    .brand-mark img {
      width: 28px;
      height: 28px;
      object-fit: contain;
    }

    .brand-sub {
      font-family: var(--sans);
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.16em;
      color: var(--lime);
      text-transform: uppercase;
    }

    .nav-links {
      display: none;
      align-items: center;
      gap: 6px;
      padding: 5px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12);
      backdrop-filter: blur(10px);
    }

    .nav-links a {
      padding: 8px 15px;
      border-radius: 999px;
      font-size: 0.875rem;
      font-weight: 500;
      color: rgba(255, 255, 255, 0.86);
      transition: background 0.18s ease, color 0.18s ease;
    }

    .nav-links a:hover {
      background: rgba(255, 255, 255, 0.14);
      color: #fff;
    }

    .nav-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .nav-signin {
      display: none;
      font-size: 0.875rem;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.88);
      padding: 9px 14px;
      border-radius: 999px;
      transition: background 0.18s ease;
    }

    .nav-signin:hover { background: rgba(255, 255, 255, 0.1); }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      border-radius: 999px;
      font-weight: 700;
      font-size: 0.92rem;
      padding: 12px 22px;
      border: 1px solid transparent;
      cursor: pointer;
      transition: transform 0.16s ease, background 0.18s ease, border-color 0.18s ease;
      white-space: nowrap;
    }

    .btn:active { transform: scale(0.98); }

    .btn-lime {
      background: var(--lime);
      color: #0a241b;
      box-shadow: 0 14px 32px -12px rgba(199, 243, 107, 0.55);
    }

    .btn-lime:hover { background: var(--lime-hover); }

    .btn-outline-light {
      background: rgba(255, 255, 255, 0.1);
      border-color: rgba(255, 255, 255, 0.28);
      color: #fff;
      backdrop-filter: blur(8px);
    }

    .btn-outline-light:hover {
      background: rgba(255, 255, 255, 0.18);
      border-color: rgba(255, 255, 255, 0.45);
    }

    .btn-dark {
      background: var(--ink);
      color: #fff;
    }

    .btn-dark:hover { background: var(--emerald-900); }

    .btn-outline-dark {
      background: transparent;
      border-color: rgba(15, 27, 22, 0.22);
      color: var(--ink);
    }

    .btn-outline-dark:hover { background: var(--soft); }

    .menu-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 42px;
      height: 42px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.24);
      background: rgba(255, 255, 255, 0.08);
      color: #fff;
      cursor: pointer;
    }

    .mobile-drawer {
      display: none;
      position: relative;
      z-index: 25;
      margin-top: 14px;
      padding: 16px;
      border-radius: 22px;
      background: rgba(8, 35, 27, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(14px);
    }

    .mobile-drawer.open { display: grid; gap: 10px; }
    .mobile-drawer a {
      padding: 10px 12px;
      border-radius: 12px;
      font-weight: 600;
      font-size: 0.95rem;
      color: rgba(255, 255, 255, 0.92);
    }
    .mobile-drawer a:hover { background: rgba(255, 255, 255, 0.1); }

    /* EDITORIAL HERO CENTERPIECE */
    .hero-body {
      position: relative;
      z-index: 10;
      max-width: 1120px;
      margin: 46px auto 0;
      text-align: center;
    }

    .hero-display-wrap {
      position: relative;
      display: inline-block;
      width: 100%;
      padding: 14px 0 22px;
    }

    .hero-title {
      margin: 0;
      font-family: var(--display);
      font-weight: 800;
      font-size: clamp(2.45rem, 8.2vw, 6.45rem);
      line-height: 0.94;
      letter-spacing: -0.045em;
      text-transform: uppercase;
      color: #fff;
      text-wrap: balance;
    }

    .hero-title .accent-hash {
      color: var(--lime);
      display: inline-block;
      transform: rotate(-8deg);
      margin-right: 4px;
    }

    /* FLOATING FROSTED PROFILE CARDS OVERLAPPING HERO EDGES WITHOUT OBSCURING WORDS */
    .float-card {
      display: none;
      position: absolute;
      z-index: 12;
      width: 158px;
      padding: 14px 12px;
      border-radius: 24px;
      background: linear-gradient(145deg, rgba(255, 255, 255, 0.28), rgba(255, 255, 255, 0.1));
      border: 1px solid rgba(255, 255, 255, 0.34);
      box-shadow: 0 24px 48px -18px rgba(4, 18, 13, 0.55);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      text-align: center;
      color: #fff;
    }

    .float-card-top {
      right: 1.5%;
      top: 18%;
      transform: rotate(8deg);
    }

    .float-card-bottom {
      left: 1.5%;
      bottom: 6px;
      transform: rotate(-8deg);
    }

    .float-avatar {
      width: 56px;
      height: 56px;
      border-radius: 999px;
      margin: 0 auto 10px;
      border: 2.5px solid rgba(255, 255, 255, 0.85);
      overflow: hidden;
      background: #134737;
    }

    .float-handle {
      font-family: var(--display);
      font-weight: 700;
      font-size: 0.9rem;
      margin: 0;
    }

    .float-meta {
      margin: 3px 0 0;
      font-size: 0.74rem;
      color: rgba(255, 255, 255, 0.82);
    }

    /* CIRCULAR LIME STAMP CTA (Reference 5 signature) */
    .hero-stamp {
      display: none;
      position: absolute;
      right: 3%;
      bottom: -18px;
      z-index: 14;
      width: 112px;
      height: 112px;
      border-radius: 999px;
      background: var(--lime);
      color: #0a241b;
      box-shadow: 0 18px 36px -12px rgba(199, 243, 107, 0.6);
      align-items: center;
      justify-content: center;
      transition: transform 0.2s ease;
    }

    .hero-stamp:hover { transform: scale(1.06) rotate(4deg); }

    .hero-arrow-tr,
    .hero-arrow-bl {
      display: none;
      position: absolute;
      z-index: 11;
      pointer-events: none;
    }

    .hero-arrow-tr { right: 1%; top: -14px; width: 70px; }
    .hero-arrow-bl { left: 1%; top: 14%; width: 70px; }

    .hero-sub {
      max-width: 600px;
      margin: 26px auto 0;
      font-size: clamp(1.02rem, 1.9vw, 1.2rem);
      line-height: 1.55;
      color: rgba(255, 255, 255, 0.84);
    }

    .hero-cta-row {
      margin-top: 28px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 12px;
    }

    /* MOBILE MINI CARD STRIP INSIDE HERO */
    .hero-mobile-cards {
      margin: 26px auto 0;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      max-width: 390px;
    }

    .mini-frost {
      padding: 12px;
      border-radius: 20px;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.24);
      backdrop-filter: blur(12px);
      text-align: left;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .mini-frost svg { width: 38px; height: 38px; flex-shrink: 0; border-radius: 999px; }

    /* ROUNDED WHITE EDITORIAL SHEET (Reference 5 lower transition) */
    .white-sheet {
      position: relative;
      z-index: 15;
      margin-top: -36px;
      border-radius: 36px;
      background: var(--paper);
      padding: 40px 22px 64px;
      box-shadow: 0 32px 90px -36px rgba(4, 18, 13, 0.65);
    }

    .sheet-inner {
      max-width: 1160px;
      margin: 0 auto;
    }

    /* 3-PILLAR ROW */
    .pillars-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
    }

    .pillar-card {
      background: var(--soft);
      border: 1px solid var(--line);
      border-radius: 26px;
      padding: 26px 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 18px;
    }

    .pillar-card h3 {
      margin: 0;
      font-family: var(--display);
      font-size: 1.25rem;
      font-weight: 800;
      line-height: 1.15;
      letter-spacing: -0.02em;
      text-transform: uppercase;
    }

    .pillar-card p {
      margin: 8px 0 0;
      font-size: 0.94rem;
      line-height: 1.55;
      color: var(--muted);
    }

    .pillar-demo {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      align-self: flex-start;
      padding: 10px 14px;
      border-radius: 16px;
      font-size: 0.82rem;
      font-weight: 700;
    }

    .pillar-demo.emerald { background: var(--emerald-900); color: #fff; }
    .pillar-demo.lime { background: var(--lime); color: #0a241b; }
    .pillar-demo.gold { background: #f6ead0; color: #3a2a08; border: 1px solid rgba(216, 182, 106, 0.5); }

    /* SECTION HEADERS */
    .section {
      margin-top: 76px;
    }

    .section-eyebrow {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--emerald-600);
      margin: 0 0 8px;
    }

    .section-title {
      margin: 0;
      font-family: var(--display);
      font-size: clamp(1.9rem, 4vw, 2.9rem);
      font-weight: 800;
      line-height: 1.08;
      letter-spacing: -0.03em;
      color: var(--ink);
    }

    .section-lead {
      margin: 12px 0 0;
      max-width: 580px;
      font-size: 1.02rem;
      line-height: 1.6;
      color: var(--muted);
    }

    /* INTERACTIVE REALISTIC CURRENT PING APP PREVIEW */
    .preview-shell {
      margin-top: 32px;
      display: grid;
      grid-template-columns: 1fr;
      gap: 28px;
      align-items: center;
      background: linear-gradient(155deg, #f3f8f5 0%, #eef5f0 100%);
      border: 1px solid rgba(19, 71, 55, 0.12);
      border-radius: 32px;
      padding: 26px 20px;
    }

    .preview-tabs {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .preview-tab {
      border: 1px solid rgba(15, 27, 22, 0.14);
      background: #fff;
      color: var(--ink);
      border-radius: 999px;
      padding: 10px 16px;
      font-size: 0.88rem;
      font-weight: 700;
      cursor: pointer;
      transition: all 0.16s ease;
    }

    .preview-tab[aria-selected="true"] {
      background: var(--emerald-900);
      border-color: var(--emerald-900);
      color: var(--lime);
      box-shadow: 0 10px 24px -12px rgba(13, 52, 40, 0.65);
    }

    .preview-copy-list {
      margin-top: 20px;
      display: grid;
      gap: 12px;
    }

    .preview-point {
      padding: 16px 18px;
      border-radius: 20px;
      background: #fff;
      border: 1px solid var(--line);
    }

    .preview-point strong {
      display: block;
      font-family: var(--display);
      font-size: 1rem;
      color: var(--ink);
    }

    .preview-point span {
      display: block;
      margin-top: 4px;
      font-size: 0.88rem;
      line-height: 1.5;
      color: var(--muted);
    }

    /* SLEEK REALISTIC DEVICE MOCKUP */
    .device-stage {
      display: flex;
      justify-content: center;
    }

    .phone-frame {
      width: 100%;
      max-width: 344px;
      border-radius: 42px;
      background: #0c1512;
      padding: 11px;
      box-shadow:
        0 34px 70px -24px rgba(11, 44, 34, 0.45),
        inset 0 0 0 1px rgba(255, 255, 255, 0.14);
    }

    .phone-screen {
      background: #fffcf5;
      color: var(--ink);
      border-radius: 32px;
      overflow: hidden;
      min-height: 556px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }

    .phone-status {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 18px 8px;
      font-size: 11px;
      font-weight: 700;
      color: var(--ink);
    }

    .phone-notch {
      width: 78px;
      height: 18px;
      border-radius: 999px;
      background: #0c1512;
    }

    .phone-content {
      flex: 1;
      padding: 6px 14px 12px;
    }

    .screen-pane { display: none; }
    .screen-pane.active { display: block; }

    .app-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 10px;
    }

    .app-title {
      font-family: var(--display);
      font-size: 1.05rem;
      font-weight: 800;
    }

    .app-chip-row {
      display: flex;
      gap: 6px;
      overflow-x: auto;
      padding-bottom: 8px;
    }

    .app-chip {
      font-size: 11px;
      font-weight: 700;
      padding: 5px 11px;
      border-radius: 999px;
      background: #eef3f0;
      color: #3e524b;
      white-space: nowrap;
    }

    .app-chip.active {
      background: #123f31;
      color: #c7f36b;
    }

    .ping-card-mock {
      background: #fff;
      border: 1px solid rgba(15, 27, 22, 0.09);
      border-radius: 18px;
      padding: 12px;
      margin-bottom: 10px;
      box-shadow: 0 6px 16px -12px rgba(13, 52, 40, 0.25);
    }

    .ping-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 7px;
    }

    .ping-author {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .ping-av {
      width: 28px;
      height: 28px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 800;
      color: #fff;
    }

    .ping-name { font-size: 12px; font-weight: 700; line-height: 1.1; }
    .ping-handle { font-size: 10px; color: var(--muted); }

    .ping-cat {
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 999px;
      background: #e7f6ee;
      color: #136d3f;
    }

    .ping-body {
      margin: 0;
      font-size: 12px;
      line-height: 1.45;
      color: #1a2923;
    }

    .ping-meta-row {
      margin-top: 8px;
      display: flex;
      gap: 12px;
      font-size: 10.5px;
      color: var(--muted);
      font-weight: 600;
    }

    .phone-bottom-nav {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      border-top: 1px solid rgba(15, 27, 22, 0.08);
      background: rgba(255, 255, 255, 0.94);
      padding: 9px 8px 12px;
      text-align: center;
      font-size: 10px;
      font-weight: 700;
      color: var(--muted);
    }

    .phone-bottom-nav .nav-active { color: var(--emerald-900); }

    /* DOWNLOAD & INSTALL GRID */
    .download-grid {
      margin-top: 28px;
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
    }

    .download-card {
      border-radius: 26px;
      border: 1px solid var(--line);
      background: var(--soft);
      padding: 24px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
    }

    .download-card.featured {
      background: linear-gradient(150deg, #0d3428, #144938);
      color: #fff;
      border-color: transparent;
    }

    .download-card h3 {
      margin: 0;
      font-family: var(--display);
      font-size: 1.3rem;
      font-weight: 800;
    }

    .download-card p {
      margin: 8px 0 0;
      font-size: 0.92rem;
      line-height: 1.55;
      color: var(--muted);
    }

    .download-card.featured p { color: rgba(255, 255, 255, 0.8); }

    .checksum {
      margin-top: 10px;
      padding: 10px 12px;
      border-radius: 14px;
      background: rgba(0, 0, 0, 0.24);
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 11px;
      line-height: 1.45;
      word-break: break-all;
      color: rgba(255, 255, 255, 0.84);
    }

    .status-note {
      display: inline-block;
      margin-top: 8px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: #8a5d10;
      background: #f8ecd0;
      padding: 4px 10px;
      border-radius: 999px;
    }

    /* FOOTER */
    .site-footer {
      margin-top: 64px;
      padding-top: 32px;
      border-top: 1px solid var(--line);
      display: flex;
      flex-direction: column;
      gap: 20px;
    }

    .footer-links {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 18px;
      font-size: 0.88rem;
      font-weight: 600;
      color: var(--muted);
    }

    .footer-links a:hover { color: var(--ink); }

    @media (min-width: 768px) {
      .page-frame { padding: 20px 24px 36px; }
      .hero-stage { padding: 26px 36px 96px; }
      .nav-links { display: inline-flex; }
      .nav-signin { display: inline-flex; }
      .menu-toggle { display: none; }
      .hero-mobile-cards { display: none; }
      .float-card, .hero-stamp, .hero-arrow-tr, .hero-arrow-bl { display: flex; flex-direction: column; }
      .hero-arrow-tr, .hero-arrow-bl { display: block; }
      .white-sheet { padding: 52px 44px 72px; }
      .pillars-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .preview-shell { grid-template-columns: 1.05fr 0.95fr; padding: 38px 36px; }
      .download-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
      .site-footer { flex-direction: row; align-items: center; justify-content: space-between; }
    }

    @media (prefers-reduced-motion: reduce) {
      html { scroll-behavior: auto; }
      *, *::before, *::after { transition: none !important; animation: none !important; }
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <!-- DEEP EMERALD EDITORIAL HERO -->
    <section class="hero-stage" aria-label="Ping by DOT introduction">
      <div class="hero-grid-bg" aria-hidden="true"></div>

      <header class="topbar">
        <a href="${escapeHtml(canonicalUrl)}" class="brand" aria-label="Ping by DOT">
          <span class="brand-mark">
            <img src="/brand/ping-icon.svg" alt="Ping" onerror="this.style.display='none'" />
          </span>
          <span>Ping</span>
          <span class="brand-sub">BY DOT</span>
        </a>

        <nav class="nav-links" aria-label="Primary navigation">
          <a href="#features">Features</a>
          <a href="#preview">App Preview</a>
          <a href="${escapeHtml(exploreHref)}">Communities</a>
          <a href="#download">Download</a>
        </nav>

        <div class="nav-actions">
          <a href="${escapeHtml(loginHref)}" class="nav-signin">Sign in</a>
          <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Join Ping</a>
          <button
            type="button"
            class="menu-toggle"
            id="mobile-menu-btn"
            aria-expanded="false"
            aria-controls="mobile-drawer"
            aria-label="Toggle navigation menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <line x1="4" y1="7" x2="20" y2="7" />
              <line x1="4" y1="12" x2="20" y2="12" />
              <line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>
        </div>
      </header>

      <nav id="mobile-drawer" class="mobile-drawer" aria-label="Mobile navigation">
        <a href="#features">Features</a>
        <a href="#preview">App Preview</a>
        <a href="${escapeHtml(exploreHref)}">Explore Ping</a>
        <a href="#download">Download Ping</a>
        <a href="${escapeHtml(loginHref)}">Sign in</a>
      </nav>

      <div class="hero-body">
        <div class="hero-display-wrap">
          <!-- Editorial Lime Arrow Top-Right -->
          <svg class="hero-arrow-tr" viewBox="0 0 90 90" fill="none" aria-hidden="true">
            <path d="M10 34 C 34 8, 76 16, 62 66" stroke="#C7F36B" stroke-width="6.5" stroke-linecap="round" />
            <path d="M46 56 L62 68 L74 52" stroke="#C7F36B" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>

          <!-- Editorial Lime Arrow Bottom-Left -->
          <svg class="hero-arrow-bl" viewBox="0 0 96 90" fill="none" aria-hidden="true">
            <path d="M12 64 C 24 22, 46 28, 38 66 C 34 80, 62 72, 78 52" stroke="#C7F36B" stroke-width="6.5" stroke-linecap="round" />
            <path d="M62 46 L80 50 L74 68" stroke="#C7F36B" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>

          <!-- Floating Frosted Profile Card 1 -->
          <div class="float-card float-card-top" aria-hidden="true">
            <div class="float-avatar">
              <svg viewBox="0 0 64 64" width="56" height="56">
                <circle cx="32" cy="32" r="32" fill="#D9F5E3"/>
                <path d="M12 62c2-11 10-17 20-17s18 6 20 17" fill="#0E3328"/>
                <circle cx="32" cy="27" r="11.5" fill="#8C5333"/>
                <path d="M20.5 25.5c0-8 5.2-13.5 11.5-13.5s11.5 5.5 11.5 13.5c-3-4-7.5-5.5-11.5-5.5s-8.5 1.5-11.5 5.5Z" fill="#141414"/>
                <circle cx="28" cy="27.5" r="1.4" fill="#10211B"/>
                <circle cx="36" cy="27.5" r="1.4" fill="#10211B"/>
                <path d="M28.5 32.5c1.3 1.7 5.7 1.7 7 0" fill="none" stroke="#10211B" stroke-width="1.7" stroke-linecap="round"/>
              </svg>
            </div>
            <p class="float-handle">@amara.ping</p>
            <p class="float-meta">Builders Hub · 1.4k</p>
          </div>

          <!-- Floating Frosted Profile Card 2 -->
          <div class="float-card float-card-bottom" aria-hidden="true">
            <div class="float-avatar">
              <svg viewBox="0 0 64 64" width="56" height="56">
                <circle cx="32" cy="32" r="32" fill="#FBEAC7"/>
                <path d="M12 62c2-11 10-17 20-17s18 6 20 17" fill="#169956"/>
                <circle cx="32" cy="27" r="11.5" fill="#C4835A"/>
                <path d="M20.5 25.5c0-8 5.2-13.5 11.5-13.5s11.5 5.5 11.5 13.5c-3-4-7.5-5.5-11.5-5.5s-8.5 1.5-11.5 5.5Z" fill="#1D1714"/>
                <circle cx="28" cy="27.5" r="1.4" fill="#10211B"/>
                <circle cx="36" cy="27.5" r="1.4" fill="#10211B"/>
                <path d="M28.5 32.5c1.3 1.7 5.7 1.7 7 0" fill="none" stroke="#10211B" stroke-width="1.7" stroke-linecap="round"/>
              </svg>
            </div>
            <p class="float-handle">@tunde.ping</p>
            <p class="float-meta">184 Pings · Active</p>
          </div>

          <h1 class="hero-title">
            <span class="accent-hash">#</span>YOUR PEOPLE.<br />
            YOUR IDEAS.<br />
            YOUR NEXT MOVE.
          </h1>

          <!-- Circular Lime Stamp CTA -->
          <a href="${escapeHtml(signupHref)}" class="hero-stamp" aria-label="Get started free on Ping">
            <svg viewBox="0 0 112 112" width="112" height="112" aria-hidden="true">
              <defs>
                <path id="stampCircle" d="M 56, 56 m -38, 0 a 38,38 0 1,1 76,0 a 38,38 0 1,1 -76,0" />
              </defs>
              <text fill="#0A241B" font-size="8.6" font-weight="800" letter-spacing="1.7">
                <textPath href="#stampCircle">GET STARTED FREE • JOIN PING • START NOW • </textPath>
              </text>
              <path d="M40 62 C 48 44, 58 64, 70 48" fill="none" stroke="#0A241B" stroke-width="3.6" stroke-linecap="round" />
              <path d="M60 47 L71 47 L70 58" fill="none" stroke="#0A241B" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </a>
        </div>

        <p class="hero-sub">
          Ping is where communities gather, builders share progress, and everyday conversations turn into real connections across Pings, Hubs, Chats, and Moments.
        </p>

        <div class="hero-cta-row">
          <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Join Ping</a>
          <a href="${escapeHtml(exploreHref)}" class="btn btn-outline-light">Explore Ping</a>
          <a href="${escapeHtml(appHomeHref)}" class="btn btn-outline-light">Launch Ping Web App</a>
        </div>

        <!-- Mobile-only compact social preview chips -->
        <div class="hero-mobile-cards" aria-hidden="true">
          <div class="mini-frost">
            <svg viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="32" fill="#D9F5E3"/>
              <path d="M12 62c2-11 10-17 20-17s18 6 20 17" fill="#0E3328"/>
              <circle cx="32" cy="27" r="11.5" fill="#8C5333"/>
            </svg>
            <div>
              <div style="font-weight:700;font-size:12px;">Builders Hub</div>
              <div style="font-size:11px;opacity:0.8;">1.4k active</div>
            </div>
          </div>
          <div class="mini-frost">
            <svg viewBox="0 0 64 64">
              <circle cx="32" cy="32" r="32" fill="#FBEAC7"/>
              <path d="M12 62c2-11 10-17 20-17s18 6 20 17" fill="#169956"/>
              <circle cx="32" cy="27" r="11.5" fill="#C4835A"/>
            </svg>
            <div>
              <div style="font-weight:700;font-size:12px;">@tunde.ping</div>
              <div style="font-size:11px;opacity:0.8;">Live in Chats</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- ROUNDED CRISP WHITE EDITORIAL SHOWCASE -->
    <main class="white-sheet">
      <div class="sheet-inner">
        <!-- 3-PILLAR BAND -->
        <section id="features" aria-label="Core Ping experiences">
          <div class="pillars-grid">
            <article class="pillar-card">
              <div>
                <h3>Find Your Communities</h3>
                <p>Join focused Hubs for builders, creators, students, and local circles — discover people who care about what you are making.</p>
              </div>
              <a href="${escapeHtml(exploreHref)}" class="pillar-demo emerald">
                <span>Explore Hubs</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <h3>Share Pings That Land</h3>
                <p>Post ideas, launches, offers, open collaborations, and milestones in a clean feed built for signal over noise.</p>
              </div>
              <a href="${escapeHtml(signupHref)}" class="pillar-demo lime">
                <span>Publish a Ping</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <h3>Chats, Moments &amp; Clips</h3>
                <p>Move effortlessly from discovery into direct Chats, 24-hour Moments, and short-form Clips inside one unified Inbox.</p>
              </div>
              <a href="${escapeHtml(chatsHref)}" class="pillar-demo gold">
                <span>Open Inbox</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>
          </div>
        </section>

        <!-- REALISTIC CURRENT PING APP PREVIEW -->
        <section id="preview" class="section" aria-label="Interactive Ping app preview">
          <p class="section-eyebrow">Live Product Preview</p>
          <h2 class="section-title">Designed to feel immediate from tap one.</h2>
          <p class="section-lead">
            Switch between Ping&apos;s real spaces — Explore, Inbox (Chats, Hubs &amp; Moments), Communities, and Profiles — exactly as they work in Ping today.
          </p>

          <div class="preview-shell">
            <div>
              <div class="preview-tabs" role="tablist" aria-label="Ping app preview screens">
                <button type="button" class="preview-tab" role="tab" aria-selected="true" data-preview-tab="explore">Explore Feed</button>
                <button type="button" class="preview-tab" role="tab" aria-selected="false" data-preview-tab="inbox">Inbox &amp; Chats</button>
                <button type="button" class="preview-tab" role="tab" aria-selected="false" data-preview-tab="hubs">Hubs</button>
                <button type="button" class="preview-tab" role="tab" aria-selected="false" data-preview-tab="profile">Profile</button>
              </div>

              <div class="preview-copy-list">
                <div class="preview-point">
                  <strong>Signal-first Explore feed</strong>
                  <span>Filter live Pings by For You, Following, Launches, Collaborations, and Opportunities without algorithmic clutter.</span>
                </div>
                <div class="preview-point">
                  <strong>Unified Inbox: Chats → Hubs → Moments</strong>
                  <span>Swipe between direct messages, active community spaces, and ephemeral updates with instant notifications.</span>
                </div>
                <div class="preview-point">
                  <strong>Verified builder &amp; creator identity</strong>
                  <span>Build a shareable Ping profile with your Pings, verified tier badges, and direct connection links.</span>
                </div>
              </div>

              <div style="margin-top:22px;display:flex;flex-wrap:wrap;gap:10px;">
                <a href="${escapeHtml(appHomeHref)}" class="btn btn-dark">Open Ping App</a>
                <a href="${escapeHtml(profileHref)}" class="btn btn-outline-dark">View Profiles</a>
              </div>
            </div>

            <!-- REALISTIC PHONE DEVICE FRAME -->
            <div class="device-stage">
              <div class="phone-frame">
                <div class="phone-screen">
                  <div>
                    <div class="phone-status">
                      <span>9:41</span>
                      <span class="phone-notch" aria-hidden="true"></span>
                      <span>5G</span>
                    </div>

                    <div class="phone-content">
                      <!-- PANE 1: EXPLORE -->
                      <div class="screen-pane active" data-preview-pane="explore">
                        <div class="app-top-row">
                          <span class="app-title">Explore</span>
                          <span style="font-size:11px;font-weight:700;color:#169956;">justping.cv/app</span>
                        </div>
                        <div class="app-chip-row">
                          <span class="app-chip active">For You</span>
                          <span class="app-chip">Launches</span>
                          <span class="app-chip">Hubs</span>
                          <span class="app-chip">Opportunities</span>
                        </div>
                        <div class="ping-card-mock">
                          <div class="ping-card-head">
                            <div class="ping-author">
                              <span class="ping-av" style="background:#124837;">AO</span>
                              <div>
                                <div class="ping-name">Amara Okafor</div>
                                <div class="ping-handle">@amara_o · 12m</div>
                              </div>
                            </div>
                            <span class="ping-cat">Launch</span>
                          </div>
                          <p class="ping-body">
                            Opening early access to our Lagos Design Systems kit inside Builders Hub tonight. Drop a reply if you want the link!
                          </p>
                          <div class="ping-meta-row">
                            <span>24 Replies</span>
                            <span>86 Likes</span>
                            <span>Share</span>
                          </div>
                        </div>
                        <div class="ping-card-mock">
                          <div class="ping-card-head">
                            <div class="ping-author">
                              <span class="ping-av" style="background:#b7872c;">TM</span>
                              <div>
                                <div class="ping-name">Tunde Mensah</div>
                                <div class="ping-handle">@tunde_m · 41m</div>
                              </div>
                            </div>
                            <span class="ping-cat">Collaboration</span>
                          </div>
                          <p class="ping-body">
                            Looking for a mobile motion designer to co-build our creator audio room prototype this weekend.
                          </p>
                          <div class="ping-meta-row">
                            <span>11 Replies</span>
                            <span>43 Likes</span>
                            <span>Ping DM</span>
                          </div>
                        </div>
                      </div>

                      <!-- PANE 2: INBOX & CHATS -->
                      <div class="screen-pane" data-preview-pane="inbox">
                        <div class="app-top-row">
                          <span class="app-title">Inbox</span>
                          <span class="app-chip active" style="padding:3px 9px;">3 Unread</span>
                        </div>
                        <div class="app-chip-row">
                          <span class="app-chip active">Chats</span>
                          <span class="app-chip">Hubs</span>
                          <span class="app-chip">Moments</span>
                        </div>
                        <div class="ping-card-mock">
                          <div class="ping-card-head" style="margin-bottom:4px;">
                            <div class="ping-author">
                              <span class="ping-av" style="background:#169956;">ZK</span>
                              <div>
                                <div class="ping-name">Zainab K.</div>
                                <div class="ping-handle">Sending the prototype notes now!</div>
                              </div>
                            </div>
                            <span style="font-size:10px;font-weight:700;color:#169956;">2m</span>
                          </div>
                        </div>
                        <div class="ping-card-mock">
                          <div class="ping-card-head" style="margin-bottom:4px;">
                            <div class="ping-author">
                              <span class="ping-av" style="background:#0d3428;">BH</span>
                              <div>
                                <div class="ping-name">Builders Hub</div>
                                <div class="ping-handle">Amara: Weekly demo starts at 7 PM</div>
                              </div>
                            </div>
                            <span style="font-size:10px;font-weight:700;color:#169956;">14m</span>
                          </div>
                        </div>
                        <div class="ping-card-mock">
                          <div class="ping-card-head" style="margin-bottom:4px;">
                            <div class="ping-author">
                              <span class="ping-av" style="background:#c48e29;">DA</span>
                              <div>
                                <div class="ping-name">David Ade</div>
                                <div class="ping-handle">Let&apos;s connect after the pitch session</div>
                              </div>
                            </div>
                            <span style="font-size:10px;color:#62756d;">1h</span>
                          </div>
                        </div>
                      </div>

                      <!-- PANE 3: HUBS -->
                      <div class="screen-pane" data-preview-pane="hubs">
                        <div class="app-top-row">
                          <span class="app-title">Hubs</span>
                          <span style="font-size:11px;font-weight:700;color:#169956;">Communities</span>
                        </div>
                        <div class="ping-card-mock" style="background:linear-gradient(145deg,#0d3428,#154c3b);color:#fff;">
                          <div style="font-family:var(--display);font-weight:800;font-size:14px;">Builders Hub</div>
                          <div style="font-size:11px;opacity:0.82;margin-top:4px;">Product makers, engineers, and designers sharing weekly demos.</div>
                          <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;">
                            <span style="font-size:11px;color:#c7f36b;font-weight:700;">1,420 members</span>
                            <span style="background:#c7f36b;color:#0a241b;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:800;">Joined</span>
                          </div>
                        </div>
                        <div class="ping-card-mock">
                          <div style="font-family:var(--display);font-weight:800;font-size:14px;">Creators &amp; Media</div>
                          <div style="font-size:11px;color:#52645d;margin-top:4px;">Storytellers, filmmakers, and community hosts exchanging clips and collabs.</div>
                          <div style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;">
                            <span style="font-size:11px;color:#169956;font-weight:700;">890 members</span>
                            <span style="background:#eef3f0;color:#0f1b16;padding:4px 10px;border-radius:999px;font-size:10px;font-weight:800;">Join Hub</span>
                          </div>
                        </div>
                      </div>

                      <!-- PANE 4: PROFILE -->
                      <div class="screen-pane" data-preview-pane="profile">
                        <div style="text-align:center;padding:8px 4px 10px;">
                          <div class="ping-av" style="width:54px;height:54px;font-size:17px;background:#0d3428;margin:0 auto 8px;border:3px solid #c7f36b;">AO</div>
                          <div style="font-family:var(--display);font-weight:800;font-size:15px;">Amara Okafor</div>
                          <div style="font-size:11px;color:#52645d;">@amara_o · Builder Plus</div>
                          <p style="margin:8px 0 0;font-size:11.5px;color:#2e4139;line-height:1.45;">
                            Building community-first tools in Lagos. Hosting weekly product teardowns on Ping.
                          </p>
                          <div style="margin-top:12px;display:grid;grid-template-columns:repeat(3,1fr);gap:6px;">
                            <div style="background:#fff;border:1px solid rgba(15,27,22,0.08);border-radius:12px;padding:8px 4px;">
                              <div style="font-weight:800;font-size:13px;">64</div>
                              <div style="font-size:10px;color:#52645d;">Pings</div>
                            </div>
                            <div style="background:#fff;border:1px solid rgba(15,27,22,0.08);border-radius:12px;padding:8px 4px;">
                              <div style="font-weight:800;font-size:13px;">418</div>
                              <div style="font-size:10px;color:#52645d;">Followers</div>
                            </div>
                            <div style="background:#fff;border:1px solid rgba(15,27,22,0.08);border-radius:12px;padding:8px 4px;">
                              <div style="font-weight:800;font-size:13px;">5</div>
                              <div style="font-size:10px;color:#52645d;">Hubs</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div class="phone-bottom-nav" aria-hidden="true">
                    <span class="nav-active">Explore</span>
                    <span>Clips</span>
                    <span>Inbox</span>
                    <span>Profile</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- HONEST DOWNLOAD & INSTALL OPTIONS -->
        <section id="download" class="section" aria-label="Install Ping">
          <p class="section-eyebrow">Get Ping Everywhere</p>
          <h2 class="section-title">Use Ping on web, Android, or iOS.</h2>
          <p class="section-lead">
            Start right in your browser or install the signed Android release or iOS Home Screen app with transparent verification details.
          </p>

          <div class="download-grid">
            <article class="download-card featured">
              <div>
                <h3>Download Ping for Android</h3>
                <p>
                  Direct signed release APK (${PUBLIC_ANDROID_RELEASE.channel} · ${PUBLIC_ANDROID_RELEASE.sizeLabel} · ${PUBLIC_ANDROID_RELEASE.minAndroid}).
                </p>
                <div class="checksum">SHA-256: ${PUBLIC_ANDROID_RELEASE.sha256}</div>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                <a href="${escapeHtml(PUBLIC_ANDROID_RELEASE.downloadUrl)}" class="btn btn-lime">Download APK</a>
                <a href="${escapeHtml(downloadHref)}" class="btn btn-outline-light">Release notes</a>
              </div>
            </article>

            <article class="download-card">
              <div>
                <h3>Install Ping on iOS</h3>
                <span class="status-note">App Store Not Yet Published</span>
                <p>
                  Open Ping in Safari on iPhone or iPad, tap Share, and select <strong>Add to Home Screen</strong> for a full-screen native-feel experience.
                </p>
              </div>
              <div>
                <a href="${escapeHtml(downloadHref)}" class="btn btn-outline-dark">iOS Install Guide</a>
              </div>
            </article>

            <article class="download-card">
              <div>
                <h3>Launch Ping Web App</h3>
                <p>
                  No download required. Explore public Pings, join Hubs, manage your profile, and message across desktop and mobile browsers.
                </p>
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:10px;">
                <a href="${escapeHtml(appHomeHref)}" class="btn btn-dark">Launch Ping Web App</a>
                <a href="${escapeHtml(loginHref)}" class="btn btn-outline-dark">Sign in</a>
              </div>
            </article>
          </div>
        </section>

        <!-- FOOTER -->
        <footer class="site-footer">
          <div style="display:flex;align-items:center;gap:10px;">
            <strong style="font-family:var(--display);font-size:1.1rem;">Ping by DOT</strong>
            <span style="font-size:0.85rem;color:var(--muted);">© ${new Date().getFullYear()} justping.cv</span>
          </div>

          <nav class="footer-links" aria-label="Footer navigation">
            <a href="${escapeHtml(appHomeHref)}">App</a>
            <a href="${escapeHtml(exploreHref)}">Explore</a>
            <a href="${escapeHtml(chatsHref)}">Chats</a>
            <a href="${escapeHtml(profileHref)}">Profile</a>
            <a href="${escapeHtml(settingsHref)}">Settings</a>
            <a href="${escapeHtml(downloadHref)}">Download</a>
            <a href="${escapeHtml(loginHref)}">Sign in</a>
            <a href="${escapeHtml(signupHref)}">Sign up</a>
            <a href="${escapeHtml(privacyHref)}">Privacy</a>
            <a href="${escapeHtml(termsHref)}">Terms</a>
          </nav>
        </footer>
      </div>
    </main>
  </div>

  <script>
    (function () {
      var menuBtn = document.getElementById("mobile-menu-btn");
      var drawer = document.getElementById("mobile-drawer");
      if (menuBtn && drawer) {
        menuBtn.addEventListener("click", function () {
          var isOpen = drawer.classList.toggle("open");
          menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        });
      }

      var tabs = document.querySelectorAll("[data-preview-tab]");
      var panes = document.querySelectorAll("[data-preview-pane]");
      tabs.forEach(function (tab) {
        tab.addEventListener("click", function () {
          var target = tab.getAttribute("data-preview-tab");
          tabs.forEach(function (t) {
            t.setAttribute("aria-selected", t === tab ? "true" : "false");
          });
          panes.forEach(function (pane) {
            if (pane.getAttribute("data-preview-pane") === target) {
              pane.classList.add("active");
            } else {
              pane.classList.remove("active");
            }
          });
        });
      });
    })();
  </script>
</body>
</html>`;
}
