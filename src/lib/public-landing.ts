import { CHRISTMAS_THEME_ENABLED } from "./christmas-theme";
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
  <title>Ping by DOT — Your Dreams. Your World. Your Possibilities.</title>
  <meta name="description" content="The world has more possibilities when we're connected. Express yourself, find your community, discover opportunities, and move forward on Ping." />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="theme-color" content="#0D3428" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:title" content="Ping by DOT — Your Dreams. Your World. Your Possibilities." />
  <meta property="og:description" content="The world is full of possibilities. Sometimes, all you need is the right connection to discover them." />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(siteUrl("/icons/icon-512.png"))}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Ping by DOT — Your Dreams. Your World. Your Possibilities." />
  <meta name="twitter:description" content="Your Dreams. Your World. Your Possibilities. Join Ping today." />
  <link rel="icon" type="image/svg+xml" href="/brand/ping-icon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <script type="application/ld+json">${structuredData}</script>
  <script>
    (function () {
      var christmasEnabled = ${CHRISTMAS_THEME_ENABLED ? "true" : "false"};
      var theme = "light";
      try {
        var rawPrefs = localStorage.getItem("ping-appearance-v2");
        if (rawPrefs) {
          var parsed = JSON.parse(rawPrefs);
          if (parsed && typeof parsed.theme === "string") {
            if (parsed.theme === "christmas" && christmasEnabled) theme = "christmas";
            else if (parsed.theme === "dark") theme = "dark";
            else if (parsed.theme === "light") theme = "light";
          }
        } else {
          var stored = localStorage.getItem("ping-theme");
          if (stored === "christmas" && christmasEnabled) theme = "christmas";
          else if (stored === "dark") theme = "dark";
        }
      } catch (e) {}
      document.documentElement.dataset.siteTheme = theme;
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) {
        meta.setAttribute("content", theme === "christmas" ? "#6B0E1A" : theme === "dark" ? "#090C0A" : "#0D3428");
      }
    })();
  </script>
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

    /* THEME SWITCHER (LIGHT / DARK / CHRISTMAS) */
    .site-theme-switcher {
      display: none;
      align-items: center;
      gap: 2px;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.09);
      border: 1px solid rgba(255, 255, 255, 0.16);
      backdrop-filter: blur(10px);
    }

    .site-theme-btn {
      border: 0;
      background: transparent;
      color: rgba(255, 255, 255, 0.8);
      font-size: 0.74rem;
      font-weight: 700;
      padding: 6px 10px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 0.16s ease, color 0.16s ease;
      white-space: nowrap;
    }

    .site-theme-btn:hover {
      color: #fff;
      background: rgba(255, 255, 255, 0.12);
    }

    .site-theme-btn[aria-pressed="true"] {
      background: #fff;
      color: var(--emerald-900);
      box-shadow: 0 4px 12px -4px rgba(0, 0, 0, 0.35);
    }

    .mobile-theme-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px 4px;
      margin-top: 4px;
      border-top: 1px solid rgba(255, 255, 255, 0.12);
    }

    .mobile-theme-label {
      font-size: 0.76rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: rgba(255, 255, 255, 0.68);
    }

    .mobile-theme-pills {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .mobile-theme-pills .site-theme-btn {
      padding: 6px 9px;
      background: rgba(255, 255, 255, 0.08);
    }

    .mobile-theme-pills .site-theme-btn[aria-pressed="true"] {
      background: #fff;
      color: var(--emerald-900);
    }

    /* SUBTLE HERO SNOWFALL LAYER (ACTIVE ONLY IN CHRISTMAS THEME) */
    .hero-snow {
      display: none;
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
      z-index: 4;
    }

    .hero-flake {
      position: absolute;
      top: -12px;
      border-radius: 999px;
      background: radial-gradient(circle, rgba(255, 255, 255, 0.96) 0%, rgba(255, 245, 236, 0.45) 68%, transparent 100%);
      opacity: 0;
      will-change: transform, opacity;
      animation: landing-snowfall var(--dur, 12s) linear var(--delay, 0s) infinite;
    }

    @keyframes landing-snowfall {
      0% { transform: translate3d(0, -16px, 0); opacity: 0; }
      12% { opacity: var(--alpha, 0.45); }
      88% { opacity: var(--alpha, 0.45); }
      100% { transform: translate3d(var(--drift, 14px), 620px, 0); opacity: 0; }
    }

    .christmas-edition-badge {
      display: none;
      align-items: center;
      gap: 6px;
      margin: 0 auto 14px;
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: #fff6ec;
      background: rgba(255, 244, 232, 0.14);
      border: 1px solid rgba(242, 214, 148, 0.42);
      backdrop-filter: blur(10px);
    }

    /* DARK THEME FOR JUSTPING.CV */
    html[data-site-theme="dark"] {
      --paper: #0f1412;
      --soft: #171e1b;
      --ink: #f3f6f2;
      --muted: #98aba2;
      --line: rgba(255, 255, 255, 0.1);
    }

    html[data-site-theme="dark"] body {
      background: #070b09;
    }

    html[data-site-theme="dark"] .hero-stage {
      background:
        radial-gradient(circle at 82% 16%, rgba(199, 243, 107, 0.14), transparent 36%),
        radial-gradient(circle at 12% 76%, rgba(216, 182, 106, 0.1), transparent 40%),
        linear-gradient(155deg, #0b1512 0%, #10241d 52%, #080f0c 100%);
    }

    html[data-site-theme="dark"] .btn-dark {
      background: var(--lime);
      color: #091b14;
    }

    html[data-site-theme="dark"] .btn-dark:hover {
      background: var(--lime-hover);
    }

    html[data-site-theme="dark"] .btn-outline-dark {
      border-color: rgba(255, 255, 255, 0.22);
      color: #f3f6f2;
    }

    html[data-site-theme="dark"] .btn-outline-dark:hover {
      background: rgba(255, 255, 255, 0.08);
    }

    html[data-site-theme="dark"] .preview-shell {
      background: linear-gradient(155deg, #131b18 0%, #0f1613 100%);
      border-color: rgba(255, 255, 255, 0.1);
    }

    html[data-site-theme="dark"] .preview-tab {
      background: #1b2420;
      border-color: rgba(255, 255, 255, 0.12);
      color: #e6efe9;
    }

    html[data-site-theme="dark"] .preview-tab[aria-selected="true"] {
      background: var(--lime);
      border-color: var(--lime);
      color: #0a2018;
    }

    html[data-site-theme="dark"] .preview-point {
      background: #171f1c;
    }

    html[data-site-theme="dark"] .phone-screen {
      background: #101513;
      color: #f3f6f2;
    }

    html[data-site-theme="dark"] .phone-status {
      color: #f3f6f2;
    }

    html[data-site-theme="dark"] .app-chip {
      background: #1c2622;
      color: #b7c8bf;
    }

    html[data-site-theme="dark"] .app-chip.active {
      background: var(--lime);
      color: #0a2018;
    }

    html[data-site-theme="dark"] .ping-card-mock {
      background: #171f1c;
      border-color: rgba(255, 255, 255, 0.09);
    }

    html[data-site-theme="dark"] .ping-body {
      color: #dde8e2;
    }

    html[data-site-theme="dark"] .phone-bottom-nav {
      background: rgba(16, 21, 19, 0.96);
      border-top-color: rgba(255, 255, 255, 0.08);
    }

    html[data-site-theme="dark"] .phone-bottom-nav .nav-active {
      color: var(--lime);
    }

    html[data-site-theme="dark"] .pillar-demo.gold {
      background: rgba(216, 182, 106, 0.16);
      color: #f2d694;
      border-color: rgba(216, 182, 106, 0.34);
    }

    html[data-site-theme="dark"] .status-note {
      background: rgba(216, 182, 106, 0.18);
      color: #f2d694;
    }

    /* CHRISTMAS EDITION THEME FOR JUSTPING.CV */
    html[data-site-theme="christmas"] {
      --emerald-950: #3a050b;
      --emerald-900: #6b0e1a;
      --emerald-800: #821523;
      --emerald-600: #991d2b;
      --lime: #fff4e8;
      --lime-hover: #ffffff;
      --gold: #d8b66a;
      --paper: #fbf6f3;
      --soft: #ffffff;
      --ink: #2a0a10;
      --muted: #6c4d52;
      --line: rgba(124, 19, 32, 0.14);
    }

    html[data-site-theme="christmas"] body {
      background: #3a050b;
    }

    html[data-site-theme="christmas"] .hero-stage {
      background:
        radial-gradient(circle at 82% 16%, rgba(242, 214, 148, 0.24), transparent 38%),
        radial-gradient(circle at 12% 78%, rgba(255, 245, 236, 0.14), transparent 42%),
        linear-gradient(155deg, #4b060f 0%, #7c121f 52%, #520811 100%);
    }

    html[data-site-theme="christmas"] .hero-snow {
      display: block;
    }

    html[data-site-theme="christmas"] .christmas-edition-badge {
      display: inline-flex;
    }

    html[data-site-theme="christmas"] .brand-sub {
      color: #f2d694;
    }

    html[data-site-theme="christmas"] .site-theme-btn[aria-pressed="true"] {
      background: #fff4e8;
      color: #6b0e1a;
    }

    html[data-site-theme="christmas"] .btn-lime {
      background: #fff4e8;
      color: #5b0a14;
      border-color: rgba(242, 214, 148, 0.55);
      box-shadow: 0 14px 32px -12px rgba(42, 4, 10, 0.65);
    }

    html[data-site-theme="christmas"] .btn-lime:hover {
      background: #ffffff;
    }

    html[data-site-theme="christmas"] .btn-dark {
      background: #7c1320;
      color: #fffaf6;
    }

    html[data-site-theme="christmas"] .btn-dark:hover {
      background: #610d18;
    }

    html[data-site-theme="christmas"] .btn-outline-dark {
      border-color: rgba(124, 19, 32, 0.24);
      color: #3a0b12;
    }

    html[data-site-theme="christmas"] .btn-outline-dark:hover {
      background: #f5eae6;
    }

    html[data-site-theme="christmas"] .mobile-drawer {
      background: rgba(68, 7, 15, 0.95);
    }

    html[data-site-theme="christmas"] .hero-title .accent-hash {
      color: #f2d694;
    }

    html[data-site-theme="christmas"] .hero-arrow-tr path,
    html[data-site-theme="christmas"] .hero-arrow-bl path {
      stroke: #f2d694;
    }

    html[data-site-theme="christmas"] .hero-stamp {
      background: #fff4e8;
      color: #6b0e1a;
      box-shadow: 0 18px 36px -12px rgba(42, 4, 10, 0.6);
    }

    html[data-site-theme="christmas"] .hero-stamp text {
      fill: #6b0e1a;
    }

    html[data-site-theme="christmas"] .hero-stamp path {
      stroke: #6b0e1a;
    }

    html[data-site-theme="christmas"] .float-card {
      background: linear-gradient(145deg, rgba(255, 250, 246, 0.24), rgba(124, 19, 32, 0.28));
      border-color: rgba(255, 245, 236, 0.42);
      box-shadow: 0 24px 48px -18px rgba(42, 4, 10, 0.65);
    }

    html[data-site-theme="christmas"] .float-avatar {
      background: #6b0e1a;
    }

    html[data-site-theme="christmas"] .white-sheet {
      background: #fbf6f3;
      box-shadow: 0 32px 90px -36px rgba(42, 4, 10, 0.68);
    }

    html[data-site-theme="christmas"] .pillar-card {
      background: #ffffff;
      border-color: rgba(124, 19, 32, 0.14);
      box-shadow: 0 14px 32px -24px rgba(107, 14, 26, 0.25);
    }

    html[data-site-theme="christmas"] .pillar-demo.emerald {
      background: #7c1320;
      color: #fffaf6;
    }

    html[data-site-theme="christmas"] .pillar-demo.lime {
      background: #f5eae6;
      color: #6b0e1a;
      border: 1px solid rgba(124, 19, 32, 0.18);
    }

    html[data-site-theme="christmas"] .pillar-demo.gold {
      background: #fbf2de;
      color: #5b3b09;
      border-color: rgba(207, 169, 84, 0.55);
    }

    html[data-site-theme="christmas"] .preview-shell {
      background: linear-gradient(155deg, #f7ece8 0%, #f3e4df 100%);
      border-color: rgba(124, 19, 32, 0.16);
    }

    html[data-site-theme="christmas"] .preview-tab {
      border-color: rgba(124, 19, 32, 0.16);
    }

    html[data-site-theme="christmas"] .preview-tab[aria-selected="true"] {
      background: #7c1320;
      border-color: #7c1320;
      color: #fff6ec;
      box-shadow: 0 10px 24px -12px rgba(107, 14, 26, 0.65);
    }

    html[data-site-theme="christmas"] .phone-frame {
      background: #2b060c;
      box-shadow:
        0 34px 70px -24px rgba(75, 6, 15, 0.45),
        inset 0 0 0 1px rgba(242, 214, 148, 0.28);
    }

    html[data-site-theme="christmas"] .phone-notch {
      background: #2b060c;
    }

    html[data-site-theme="christmas"] .phone-screen {
      background: #fbf6f3;
    }

    html[data-site-theme="christmas"] .app-chip {
      background: #f3e6e2;
      color: #64363d;
    }

    html[data-site-theme="christmas"] .app-chip.active {
      background: #7c1320;
      color: #fff5ec;
    }

    html[data-site-theme="christmas"] .ping-card-mock {
      border-color: rgba(124, 19, 32, 0.12);
      box-shadow: 0 6px 16px -12px rgba(107, 14, 26, 0.24);
    }

    html[data-site-theme="christmas"] .ping-cat {
      background: #f7e8e6;
      color: #8a1826;
    }

    html[data-site-theme="christmas"] .ping-body {
      color: #361319;
    }

    html[data-site-theme="christmas"] .phone-bottom-nav {
      background: rgba(251, 246, 243, 0.95);
      border-top-color: rgba(124, 19, 32, 0.12);
    }

    html[data-site-theme="christmas"] .phone-bottom-nav .nav-active {
      color: #7c1320;
    }

    html[data-site-theme="christmas"] .download-card {
      background: #ffffff;
      border-color: rgba(124, 19, 32, 0.14);
    }

    html[data-site-theme="christmas"] .download-card.featured {
      background: linear-gradient(150deg, #5a0a14, #841624);
      color: #fffaf6;
      border-color: rgba(242, 214, 148, 0.3);
    }

    html[data-site-theme="christmas"] .status-note {
      background: #fbf2de;
      color: #6d460b;
    }

    @media (min-width: 768px) {
      .page-frame { padding: 20px 24px 36px; }
      .hero-stage { padding: 26px 36px 96px; }
      .nav-links { display: inline-flex; }
      .nav-signin { display: inline-flex; }
      .site-theme-switcher { display: inline-flex; }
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
      .hero-snow { display: none !important; }
      *, *::before, *::after { transition: none !important; animation: none !important; }
    }
    /* Repositioned Welcome Sections & Balanced 3+2 Storytelling Grid */
    .dream-form {
      max-width: 560px;
      margin: 24px auto 0;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.2);
      border-radius: 24px;
      padding: 18px;
      backdrop-filter: blur(10px);
      text-align: left;
    }
    .dream-form-label {
      display: block;
      font-family: var(--display);
      font-weight: 700;
      font-size: 1.05rem;
      color: #fff;
      margin-bottom: 4px;
    }
    .dream-form-copy {
      font-size: 0.86rem;
      line-height: 1.5;
      color: rgba(255, 255, 255, 0.82);
      margin: 0 0 12px;
    }
    .dream-form-row { display: flex; flex-wrap: wrap; gap: 8px; }
    .dream-input {
      flex: 1 1 220px;
      min-height: 44px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.28);
      background: rgba(8, 35, 27, 0.55);
      color: #fff;
      padding: 0 18px;
      font-family: var(--sans);
      font-size: 0.95rem;
    }
    .dream-input:focus-visible {
      outline: 3px solid var(--lime);
      outline-offset: 2px;
      border-color: var(--lime);
    }
    .dream-microcopy {
      font-size: 0.78rem;
      color: rgba(255, 255, 255, 0.72);
      margin: 8px 0 0;
    }
    .dream-echo {
      margin-bottom: 28px;
      border-radius: 20px;
      background: var(--soft);
      border: 1px solid var(--line);
      padding: 20px 24px;
      text-align: center;
    }
    .dream-echo-label {
      font-size: 0.75rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--emerald-600);
      margin: 0 0 6px;
    }
    .dream-echo-text {
      font-family: var(--display);
      font-size: 1.25rem;
      font-weight: 700;
      margin: 0;
      color: var(--ink);
    }
    .story-eyebrow {
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--emerald-600);
      margin: 0 0 8px;
    }
    .story-grid-5 {
      display: grid;
      grid-template-columns: 1fr;
      gap: 18px;
    }
    @media (min-width: 720px) {
      .story-grid-5 { grid-template-columns: repeat(2, 1fr); }
    }
    @media (min-width: 1024px) {
      .story-grid-5 { grid-template-columns: repeat(6, 1fr); }
      .story-grid-5 > .pillar-card:nth-child(-n+3) { grid-column: span 2; }
      .story-grid-5 > .pillar-card:nth-child(n+4) { grid-column: span 3; }
    }
    .belongs-section {
      margin-top: 48px;
      border-radius: 28px;
      background: var(--soft);
      border: 1px solid rgba(15, 27, 22, 0.08);
      padding: 44px 32px;
      text-align: center;
    }
    .belongs-closing {
      font-family: var(--display);
      font-weight: 700;
      font-size: 1.15rem;
      margin: 0 0 22px;
      color: var(--ink);
    }
    .final-invitation {
      margin-top: 48px;
      border-radius: 28px;
      background: linear-gradient(155deg, #0d3428 0%, #124837 60%, #0b2c22 100%);
      color: #fff;
      padding: 56px 32px;
      text-align: center;
    }
    .final-tagline {
      font-size: 0.86rem;
      letter-spacing: 0.06em;
      color: rgba(255, 255, 255, 0.75);
      margin: 20px 0 0;
      font-weight: 600;
    }
    html[data-site-theme="dark"] .dream-echo,
    html[data-site-theme="dark"] .belongs-section {
      background: #121a17;
      border-color: rgba(255, 255, 255, 0.12);
    }
    html[data-site-theme="dark"] .dream-echo-text,
    html[data-site-theme="dark"] .belongs-closing { color: #f1f5f3; }
    html[data-site-theme="christmas"] .final-invitation {
      background: linear-gradient(155deg, #6b0e1a 0%, #8a1622 60%, #480911 100%);
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <!-- DEEP EMERALD EDITORIAL HERO -->
    <section class="hero-stage" aria-label="Ping by DOT introduction">
      <div class="hero-grid-bg" aria-hidden="true"></div>
      <div class="hero-snow" aria-hidden="true">
        <span class="hero-flake" style="left:6%;width:4px;height:4px;--dur:11s;--delay:-2s;--drift:14px;--alpha:0.48;"></span>
        <span class="hero-flake" style="left:16%;width:3px;height:3px;--dur:14s;--delay:-6s;--drift:-12px;--alpha:0.34;"></span>
        <span class="hero-flake" style="left:27%;width:5px;height:5px;--dur:12.5s;--delay:-4s;--drift:16px;--alpha:0.52;"></span>
        <span class="hero-flake" style="left:39%;width:3px;height:3px;--dur:15s;--delay:-9s;--drift:-10px;--alpha:0.36;"></span>
        <span class="hero-flake" style="left:52%;width:4px;height:4px;--dur:11.8s;--delay:-1s;--drift:12px;--alpha:0.44;"></span>
        <span class="hero-flake" style="left:65%;width:5px;height:5px;--dur:13.2s;--delay:-7s;--drift:-16px;--alpha:0.5;"></span>
        <span class="hero-flake" style="left:78%;width:3px;height:3px;--dur:14.4s;--delay:-3s;--drift:10px;--alpha:0.38;"></span>
        <span class="hero-flake" style="left:89%;width:4px;height:4px;--dur:12s;--delay:-5s;--drift:-14px;--alpha:0.46;"></span>
        <span class="hero-flake" style="left:95%;width:3px;height:3px;--dur:15.5s;--delay:-10s;--drift:8px;--alpha:0.32;"></span>
      </div>

      <header class="topbar">
        <a href="${escapeHtml(canonicalUrl)}" class="brand" aria-label="Ping by DOT">
          <span class="brand-mark">
            <img id="landing-brand-icon" src="/brand/ping-icon.svg" alt="Ping" onerror="this.style.display='none'" />
          </span>
          <span>Ping</span>
          <span class="brand-sub">BY DOT</span>
        </a>

        <nav class="nav-links" aria-label="Primary navigation">
          <a href="#story">Why Ping</a>
          <a href="#preview">App Preview</a>
          <a href="/founder">The Founder</a>
          <a href="${escapeHtml(exploreHref)}">Explore</a>
          <a href="#download">Download</a>
        </nav>

        <div class="nav-actions">
          <div class="site-theme-switcher" role="group" aria-label="Choose theme">
            <button type="button" class="site-theme-btn" data-set-site-theme="light" aria-pressed="true">Light</button>
            <button type="button" class="site-theme-btn" data-set-site-theme="dark" aria-pressed="false">Dark</button>${
              CHRISTMAS_THEME_ENABLED
                ? `
            <button type="button" class="site-theme-btn" data-set-site-theme="christmas" aria-pressed="false">❄ Christmas</button>`
                : ""
            }
          </div>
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
        <a href="#story">Why Ping</a>
        <a href="#preview">App Preview</a>
        <a href="/founder">The Founder</a>
        <a href="${escapeHtml(exploreHref)}">Explore Ping</a>
        <a href="#download">Download Ping</a>
        <a href="${escapeHtml(loginHref)}">Sign in</a>
        <div class="mobile-theme-row" role="group" aria-label="Choose theme">
          <span class="mobile-theme-label">Theme</span>
          <div class="mobile-theme-pills">
            <button type="button" class="site-theme-btn" data-set-site-theme="light" aria-pressed="true">Light</button>
            <button type="button" class="site-theme-btn" data-set-site-theme="dark" aria-pressed="false">Dark</button>${
              CHRISTMAS_THEME_ENABLED
                ? `
            <button type="button" class="site-theme-btn" data-set-site-theme="christmas" aria-pressed="false">❄ Christmas</button>`
                : ""
            }
          </div>
        </div>
      </nav>

      <div class="hero-body">
        <div class="christmas-edition-badge" aria-hidden="true">❄ Limited Edition · Christmas Theme</div>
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
            YOUR DREAMS.<br />
            YOUR WORLD.<br />
            YOUR POSSIBILITIES.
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
          The world is full of possibilities. Sometimes, all you need is the right connection to discover them. Meet people, find your community, share what you&apos;re building, and explore what&apos;s next.
        </p>

        <!-- Non-mandatory "What's your dream?" invitation -->
        <form id="dream-form" class="dream-form" aria-label="What is your dream?">
          <label for="dream-input" class="dream-form-label">What&apos;s your dream?</label>
          <p class="dream-form-copy">
            Maybe it&apos;s a business you want to build. A talent you want the world to see. A career you want to pursue. A community you want to create. Tell us what you&apos;re dreaming about.
          </p>
          <div class="dream-form-row">
            <input
              id="dream-input"
              class="dream-input"
              type="text"
              placeholder="I dream of..."
              maxlength="180"
            />
            <button type="submit" class="btn btn-lime" style="min-height:44px;">Let&apos;s make it possible.</button>
          </div>
          <p class="dream-microcopy">You don&apos;t need to have everything figured out.</p>
        </form>

        <div class="hero-cta-row">
          <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Find your place on Ping.</a>
          <a href="${escapeHtml(exploreHref)}" class="btn btn-outline-light">Discover Ping.</a>
          <a href="/founder" class="btn btn-outline-light">The Founder</a>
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
        <!-- SECTION THREE: EMOTIONAL STORYTELLING (5 DIMENSIONS) -->
        <section id="story" aria-label="The world of Ping">
          <div id="dream-echo" class="dream-echo" hidden>
            <p class="dream-echo-label">Your dream deserves a chance</p>
            <p id="dream-echo-text" class="dream-echo-text"></p>
          </div>

          <div id="features" class="story-grid-5">
            <article class="pillar-card">
              <div>
                <p class="story-eyebrow">Expression</p>
                <h3>For everything you want to share.</h3>
                <p>Your thoughts, ideas, experiences, ambitions and stories deserve a place. Share what matters to you and let the world discover what you have to offer.</p>
              </div>
              <a href="${escapeHtml(signupHref)}" class="pillar-demo emerald">
                <span>Share your story</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <p style="font-size:0.72rem;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#169956;margin:0 0 8px;">Visibility</p>
                <h3>For the things you want the world to see.</h3>
                <p>Your talent deserves an audience. Your ideas deserve to be heard. Your journey deserves room to grow.</p>
              </div>
              <a href="${escapeHtml(exploreHref)}" class="pillar-demo lime">
                <span>Discover Ping</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <p style="font-size:0.72rem;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#169956;margin:0 0 8px;">Community</p>
                <h3>For the people you haven&apos;t met yet.</h3>
                <p>Find people who understand your interests, share your ambitions and open your world to new perspectives.</p>
              </div>
              <a href="${escapeHtml(exploreHref)}" class="pillar-demo gold">
                <span>Find your people</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <p style="font-size:0.72rem;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#169956;margin:0 0 8px;">Opportunity</p>
                <h3>For the possibilities waiting to be discovered.</h3>
                <p>Discover people, resources, partnerships, customers, mentorship and opportunities that could take you somewhere new.</p>
              </div>
              <a href="${escapeHtml(exploreHref)}" class="pillar-demo emerald">
                <span>Discover what&apos;s possible</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>

            <article class="pillar-card">
              <div>
                <p style="font-size:0.72rem;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:#169956;margin:0 0 8px;">Progress</p>
                <h3>For everything you hope to become.</h3>
                <p>Sometimes one conversation changes everything. One connection opens a door. One opportunity starts a new chapter. Keep moving. Keep discovering. Keep becoming.</p>
              </div>
              <a href="${escapeHtml(signupHref)}" class="pillar-demo lime">
                <span>Join Ping</span>
                <span aria-hidden="true">→</span>
              </a>
            </article>
          </div>
        </section>

        <!-- SECTION FOUR: EVERYONE BELONGS -->
        <section class="section belongs-section" aria-label="Everyone belongs on Ping">
          <p class="section-eyebrow">Everyone Belongs</p>
          <h2 class="section-title" style="max-width:720px;margin-left:auto;margin-right:auto;">Whatever your dream, there&apos;s room for you here.</h2>
          <p class="section-lead" style="max-width:680px;margin-left:auto;margin-right:auto;">
            Whether you&apos;re a student, creator, entrepreneur, professional, business owner, artist, organisation or someone still figuring things out, you belong in a world built around possibilities.
            You don&apos;t have to be successful to be here. You don&apos;t have to have everything figured out. You just have to be open to what could be possible.
          </p>
          <p class="belongs-closing">Come as you are. Discover what you can become.</p>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px;">
            <a href="${escapeHtml(signupHref)}" class="btn btn-dark">Join the Ping community.</a>
            <a href="/ping" class="btn btn-outline-dark">Explore the Ping Platform</a>
            <a href="/founder" class="btn btn-outline-dark">Meet Dum Victor →</a>
          </div>
          <div style="margin-top:28px;padding-top:22px;border-top:1px solid var(--line);max-width:760px;margin-left:auto;margin-right:auto;text-align:left;">
            <p class="story-eyebrow" style="margin-bottom:6px;">What&apos;s Your Dream Africa Challenge · Dec 2026 – Feb 2027</p>
            <p style="font-size:0.95rem;line-height:1.6;margin:0 0 8px;">
              <strong>Phase One:</strong> 10 million people sharing their dreams and 1 million free Builders Hub members unlocking Leapfrog access, The Founder Sessions, Founder Knowledge, private live events, conditional DOT DEMO invitations and consideration for <strong>DOT BUILD V1 (Phase Two, Mar–Apr 2027; DOT DEMO Apr 2027)</strong>.
            </p>
            <p style="font-size:0.82rem;line-height:1.5;color:var(--muted);margin:0;">
              Programme disclosure: The $10,000 per member ($10 billion aggregate) figure represents estimated programme value, not a cash grant, guaranteed payout or guaranteed investment. Builders Hub membership is free and completely separate from optional paid Builder Plus and Builder Pro plans.
            </p>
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

        <!-- FINAL INVITATION -->
        <section class="section final-invitation" aria-label="Final invitation">
          <p class="section-eyebrow" style="color:#c7f36b;">The World Has More Possibilities When We&apos;re Connected</p>
          <h2 class="section-title" style="color:#fff;max-width:680px;margin-left:auto;margin-right:auto;">Your next chapter could start here.</h2>
          <p class="section-lead" style="color:rgba(255,255,255,0.85);max-width:620px;margin-left:auto;margin-right:auto;">
            The people you need to meet. The community you haven&apos;t found. The opportunity you haven&apos;t discovered. The dream you haven&apos;t started pursuing. There&apos;s a whole world of possibilities waiting.
          </p>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:24px;">
            <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Join Ping.</a>
            <a href="/founder" class="btn btn-outline-light">Read the Founder&apos;s Story</a>
          </div>
          <p class="final-tagline">Your Dreams. Your World. Your Possibilities.</p>
        </section>

        <!-- FOOTER -->
        <footer class="site-footer">
          <div style="display:flex;align-items:center;gap:10px;">
            <strong style="font-family:var(--display);font-size:1.1rem;">Ping by DOT</strong>
            <span style="font-size:0.85rem;color:var(--muted);">© ${new Date().getFullYear()} justping.cv</span>
          </div>

          <nav class="footer-links" aria-label="Footer navigation">
            <a href="/founder">The Founder</a>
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

      var dreamForm = document.getElementById("dream-form");
      var dreamInput = document.getElementById("dream-input");
      var dreamEcho = document.getElementById("dream-echo");
      var dreamEchoText = document.getElementById("dream-echo-text");
      var storyEl = document.getElementById("story");
      if (dreamForm && storyEl) {
        dreamForm.addEventListener("submit", function (e) {
          e.preventDefault();
          var val = dreamInput ? dreamInput.value.trim() : "";
          if (!val) {
            if (dreamInput) dreamInput.focus();
            if (dreamEcho && dreamEchoText) {
              dreamEchoText.textContent = "Share what you\u2019re dreaming about \u2014 even a few words is enough to begin.";
              dreamEcho.hidden = false;
            }
            return;
          }
          if (dreamEcho && dreamEchoText) {
            dreamEchoText.textContent = "\u201C" + val + "\u201D";
            dreamEcho.hidden = false;
          }
          storyEl.scrollIntoView({ behavior: "smooth", block: "start" });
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
      var christmasEnabled = ${CHRISTMAS_THEME_ENABLED ? "true" : "false"};
      var themeBtns = document.querySelectorAll("[data-set-site-theme]");
      var brandIcon = document.getElementById("landing-brand-icon");

      function applySiteTheme(nextTheme, persist) {
        var resolved =
          nextTheme === "christmas" && christmasEnabled
            ? "christmas"
            : nextTheme === "dark"
              ? "dark"
              : "light";
        document.documentElement.dataset.siteTheme = resolved;
        if (brandIcon) {
          brandIcon.setAttribute(
            "src",
            resolved === "christmas" ? "/brand/ping-icon-gold.svg" : "/brand/ping-icon.svg"
          );
        }
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
          meta.setAttribute(
            "content",
            resolved === "christmas" ? "#6B0E1A" : resolved === "dark" ? "#090C0A" : "#0D3428"
          );
        }
        themeBtns.forEach(function (btn) {
          btn.setAttribute(
            "aria-pressed",
            btn.getAttribute("data-set-site-theme") === resolved ? "true" : "false"
          );
        });
        if (persist) {
          try {
            localStorage.setItem("ping-theme", resolved);
            var existing = {};
            var raw = localStorage.getItem("ping-appearance-v2");
            if (raw) {
              var parsed = JSON.parse(raw);
              if (parsed && typeof parsed === "object") existing = parsed;
            }
            existing.theme = resolved;
            existing.preset = resolved === "christmas" ? "christmas" : resolved === "light" ? "light" : (existing.preset && existing.preset !== "christmas" && existing.preset !== "light" ? existing.preset : "obsidian");
            localStorage.setItem("ping-appearance-v2", JSON.stringify(existing));
          } catch (e) {}
        }
      }

      applySiteTheme(document.documentElement.dataset.siteTheme || "light", false);
      themeBtns.forEach(function (btn) {
        btn.addEventListener("click", function () {
          var next = btn.getAttribute("data-set-site-theme") || "light";
          applySiteTheme(next, true);
        });
      });
    })();
  </script>
</body>
</html>`;
}
