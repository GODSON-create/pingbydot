import { CANONICAL_HOST, SITE_NAME, SITE_ORIGIN, appPath, publicWebsiteUrl, siteUrl } from "./site";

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
 * Renders the public Ping by DOT marketing and download website served at `https://justping.cv/`.
 * Independent of `/app` (no automatic redirect into the product) while linking cleanly into
 * `/app`, `/app/explore`, `/app/login`, `/app/signup`, `/app/chats`, `/app/profile`, `/app/settings`,
 * and `/app/download`.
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
          "Ping by DOT — social, communication, discovery, and builder network. Share Pings, connect in Chats, join Hubs and Signals, and install Ping on Android, iOS (PWA), or the web.",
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
  }).replaceAll("<", "\\u003c");

  const year = new Date().getUTCFullYear();
  const displayOriginHost = escapeHtml(CANONICAL_HOST);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#090B0A" />
  <title>Ping by DOT — Build in Public. Connect, Communicate &amp; Discover.</title>
  <meta
    name="description"
    content="Ping by DOT is the social, communication, and discovery network for builders and communities. Share Pings and Moments, talk in real-time Chats, Hubs, and Signals, and launch the Ping web app or install Ping on Android and iPhone."
  />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta property="og:title" content="Ping by DOT — Build in Public. Connect, Communicate &amp; Discover." />
  <meta
    property="og:description"
    content="Share Pings, Moments, and Clips; message in real-time Chats, Hubs, and Signals; and install Ping on Android, iPhone (PWA), or launch the web app."
  />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(logoUrl)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Ping by DOT — Build in Public. Connect, Communicate &amp; Discover." />
  <meta
    name="twitter:description"
    content="Discover people, share Pings, communicate in Chats, Hubs, and Signals, and download Ping."
  />
  <meta name="twitter:image" content="${escapeHtml(logoUrl)}" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <link rel="icon" href="/icons/icon-192.png" sizes="192x192" type="image/png" />
  <link rel="icon" href="/brand/ping-icon.svg" type="image/svg+xml" />
  <link rel="apple-touch-icon" href="/icons/apple-touch-icon-180.png" sizes="180x180" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link
    rel="stylesheet"
    href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600..800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap"
  />
  <script type="application/ld+json">${structuredData}</script>
  <style>
    :root {
      --bg: #090b0a;
      --surface: #121714;
      --surface-elevated: #171e1a;
      --forest: #173c32;
      --lime: #c7f36b;
      --lime-ink: #0f241d;
      --gold: #d8b66a;
      --ink: #f4f7f2;
      --muted: #a6b4ac;
      --border: rgba(199, 243, 107, 0.16);
      --border-soft: rgba(244, 247, 242, 0.11);
      --radius-lg: 24px;
      --radius-md: 16px;
      --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, -apple-system, sans-serif;
      --font-sans: "Hanken Grotesk", ui-sans-serif, system-ui, -apple-system, sans-serif;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      scroll-behavior: smooth;
      background: var(--bg);
      color: var(--ink);
      overflow-x: clip;
    }

    body {
      margin: 0;
      font-family: var(--font-sans);
      font-size: 16px;
      line-height: 1.6;
      color: var(--ink);
      background:
        radial-gradient(62% 40% at 86% 4%, rgba(199, 243, 107, 0.15), transparent 72%),
        radial-gradient(50% 35% at 8% 18%, rgba(23, 60, 50, 0.55), transparent 74%),
        var(--bg);
      overflow-x: clip;
      -webkit-font-smoothing: antialiased;
    }

    a {
      color: inherit;
      text-decoration: none;
    }

    .skip-link {
      position: absolute;
      left: -9999px;
      top: 12px;
      z-index: 100;
      background: var(--lime);
      color: var(--lime-ink);
      padding: 10px 18px;
      border-radius: 999px;
      font-weight: 700;
    }
    .skip-link:focus {
      left: 16px;
    }

    .shell {
      width: 100%;
      max-width: 1160px;
      margin: 0 auto;
      padding: 0 20px;
    }

    /* Header */
    .site-header {
      position: sticky;
      top: 0;
      z-index: 50;
      padding: max(12px, env(safe-area-inset-top)) 16px 12px;
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      background: rgba(9, 11, 10, 0.82);
      border-bottom: 1px solid var(--border-soft);
    }

    .header-inner {
      max-width: 1160px;
      margin: 0 auto;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      min-height: 48px;
    }

    .brand {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }

    .brand img {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: block;
    }

    .brand-wordmark {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
    }

    .brand-name {
      font-family: var(--font-display);
      font-size: 1.35rem;
      font-weight: 800;
      letter-spacing: -0.02em;
    }

    .brand-sub {
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--lime);
    }

    .desktop-nav {
      display: none;
      align-items: center;
      gap: 6px;
    }

    .desktop-nav a {
      padding: 8px 13px;
      border-radius: 999px;
      font-size: 0.9rem;
      font-weight: 500;
      color: var(--muted);
      transition: background 0.15s ease, color 0.15s ease;
    }

    .desktop-nav a:hover {
      background: rgba(244, 247, 242, 0.08);
      color: var(--ink);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 44px;
      padding: 10px 18px;
      border-radius: 999px;
      font-family: var(--font-sans);
      font-size: 0.92rem;
      font-weight: 700;
      line-height: 1.2;
      border: 1px solid transparent;
      cursor: pointer;
      transition: transform 0.14s ease, background 0.14s ease, border-color 0.14s ease;
      text-align: center;
    }

    .btn:active {
      transform: scale(0.98);
    }

    .btn-primary {
      background: var(--lime);
      color: var(--lime-ink);
    }

    .btn-primary:hover {
      background: #d5f889;
    }

    .btn-secondary {
      background: rgba(244, 247, 242, 0.07);
      border-color: var(--border-soft);
      color: var(--ink);
    }

    .btn-secondary:hover {
      background: rgba(244, 247, 242, 0.13);
      border-color: rgba(199, 243, 107, 0.35);
    }

    .btn-outline {
      background: transparent;
      border-color: rgba(199, 243, 107, 0.35);
      color: var(--lime);
    }

    .btn-outline:hover {
      background: rgba(199, 243, 107, 0.1);
    }

    .btn-compact {
      min-height: 38px;
      padding: 8px 14px;
      font-size: 0.84rem;
    }

    .hide-sm {
      display: none;
    }

    .menu-toggle {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 40px;
      min-width: 44px;
      padding: 8px 12px;
      border-radius: 999px;
      border: 1px solid var(--border-soft);
      background: rgba(244, 247, 242, 0.06);
      color: var(--ink);
      font-family: var(--font-sans);
      font-size: 0.85rem;
      font-weight: 600;
      cursor: pointer;
    }

    .mobile-drawer {
      display: none;
      max-width: 1160px;
      margin: 12px auto 0;
      padding: 14px;
      border-radius: 20px;
      background: var(--surface-elevated);
      border: 1px solid var(--border-soft);
      flex-direction: column;
      gap: 6px;
    }

    .mobile-drawer.open {
      display: flex;
    }

    .mobile-drawer a {
      padding: 11px 14px;
      border-radius: 12px;
      font-size: 0.95rem;
      font-weight: 600;
      color: var(--ink);
    }

    .mobile-drawer a:hover {
      background: rgba(244, 247, 242, 0.08);
    }

    /* Hero */
    .hero {
      padding: 48px 0 40px;
    }

    .hero-grid {
      display: grid;
      gap: 32px;
      align-items: center;
    }

    .eyebrow {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 13px;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: rgba(23, 60, 50, 0.48);
      color: var(--lime);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .live-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--lime);
      box-shadow: 0 0 0 4px rgba(199, 243, 107, 0.22);
      flex-shrink: 0;
    }

    h1, h2, h3 {
      font-family: var(--font-display);
      letter-spacing: -0.025em;
      line-height: 1.1;
      margin: 0;
    }

    .hero h1 {
      margin-top: 18px;
      font-size: clamp(2.25rem, 6vw, 4.1rem);
      font-weight: 800;
    }

    .accent {
      color: var(--lime);
    }

    .gold {
      color: var(--gold);
    }

    .hero-lead {
      margin: 18px 0 0;
      max-width: 58ch;
      font-size: clamp(1rem, 2.2vw, 1.16rem);
      color: var(--muted);
    }

    .hero-actions {
      margin-top: 26px;
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }

    .hero-links {
      margin-top: 18px;
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      font-size: 0.88rem;
      color: var(--muted);
    }

    .hero-links a {
      color: var(--ink);
      text-decoration: underline;
      text-decoration-color: rgba(199, 243, 107, 0.45);
      text-underline-offset: 4px;
    }

    .hero-links a:hover {
      color: var(--lime);
    }

    .preview-card {
      border-radius: 28px;
      padding: 24px;
      background: linear-gradient(155deg, rgba(23, 60, 50, 0.56), rgba(18, 23, 20, 0.96));
      border: 1px solid var(--border);
      box-shadow: 0 28px 64px -28px rgba(0, 0, 0, 0.75);
    }

    .preview-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-size: 0.74rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--lime);
    }

    .preview-card h2 {
      margin-top: 14px;
      font-size: 1.55rem;
    }

    .preview-card > p {
      margin: 8px 0 18px;
      font-size: 0.94rem;
      color: var(--muted);
    }

    .preview-list {
      display: grid;
      gap: 10px;
    }

    .preview-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 14px;
      border-radius: 16px;
      background: rgba(9, 11, 10, 0.58);
      border: 1px solid var(--border-soft);
    }

    .preview-item-left {
      min-width: 0;
    }

    .preview-item strong {
      display: block;
      font-size: 0.92rem;
    }

    .preview-item span {
      display: block;
      font-size: 0.82rem;
      color: var(--muted);
    }

    .pill-tag {
      flex-shrink: 0;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(199, 243, 107, 0.14);
      border: 1px solid rgba(199, 243, 107, 0.3);
      color: var(--lime);
      font-size: 0.7rem;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
    }

    /* Highlight bar */
    .highlights {
      padding: 18px 0 36px;
    }

    .highlight-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 12px;
    }

    .highlight-item {
      padding: 16px 18px;
      border-radius: 18px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
    }

    .highlight-item strong {
      display: block;
      font-family: var(--font-display);
      font-size: 1.15rem;
      color: var(--lime);
    }

    .highlight-item span {
      display: block;
      margin-top: 3px;
      font-size: 0.84rem;
      color: var(--muted);
    }

    /* Sections */
    .section {
      padding: 56px 0;
      border-top: 1px solid var(--border-soft);
    }

    .section-head {
      max-width: 64ch;
      margin-bottom: 28px;
    }

    .section-head h2 {
      margin-top: 12px;
      font-size: clamp(1.7rem, 4vw, 2.65rem);
      font-weight: 800;
    }

    .section-head p {
      margin: 12px 0 0;
      color: var(--muted);
      font-size: 1rem;
    }

    .cards-grid {
      display: grid;
      gap: 16px;
    }

    .card {
      padding: 22px;
      border-radius: 22px;
      background: var(--surface);
      border: 1px solid var(--border-soft);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .card-featured {
      border-color: rgba(199, 243, 107, 0.42);
      background: linear-gradient(165deg, rgba(23, 60, 50, 0.34), var(--surface));
    }

    .kicker {
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--lime);
    }

    .card h3 {
      font-size: 1.2rem;
      font-weight: 700;
    }

    .card p {
      margin: 0;
      font-size: 0.93rem;
      color: var(--muted);
    }

    .status-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 0.72rem;
      font-weight: 700;
    }

    .badge-live {
      background: rgba(199, 243, 107, 0.16);
      color: var(--lime);
      border: 1px solid rgba(199, 243, 107, 0.34);
    }

    .badge-pending {
      background: rgba(216, 182, 106, 0.14);
      color: var(--gold);
      border: 1px solid rgba(216, 182, 106, 0.32);
    }

    .meta-box {
      padding: 12px 14px;
      border-radius: 14px;
      background: rgba(9, 11, 10, 0.56);
      border: 1px solid var(--border-soft);
      font-size: 0.8rem;
      color: var(--muted);
      display: grid;
      gap: 6px;
    }

    .meta-box strong {
      color: var(--ink);
    }

    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 0.76rem;
      word-break: break-all;
      color: var(--ink);
    }

    .card-actions {
      margin-top: auto;
      padding-top: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .card-actions .btn {
      width: 100%;
    }

    .guide-grid {
      margin-top: 24px;
      display: grid;
      gap: 16px;
    }

    .steps-list {
      margin: 6px 0 0;
      padding-left: 20px;
      color: var(--muted);
      font-size: 0.9rem;
      display: grid;
      gap: 8px;
    }

    .steps-list strong {
      color: var(--ink);
    }

    .banner-cta {
      padding: 28px;
      border-radius: 28px;
      background: linear-gradient(135deg, rgba(23, 60, 50, 0.72), rgba(18, 23, 20, 0.96));
      border: 1px solid var(--border);
      display: grid;
      gap: 20px;
      align-items: center;
    }

    .banner-cta h2 {
      font-size: clamp(1.5rem, 3.5vw, 2.2rem);
    }

    .banner-cta p {
      margin: 8px 0 0;
      color: var(--muted);
      max-width: 60ch;
    }

    .banner-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }

    .footer {
      border-top: 1px solid var(--border-soft);
      padding: 40px 0 max(36px, env(safe-area-inset-bottom));
      color: var(--muted);
      font-size: 0.88rem;
    }

    .footer-grid {
      display: grid;
      gap: 28px;
    }

    .footer-col {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .footer-col h3 {
      font-size: 0.95rem;
      color: var(--ink);
      margin-bottom: 4px;
    }

    .footer-col a {
      color: var(--muted);
    }

    .footer-col a:hover {
      color: var(--lime);
    }

    .footer-bottom {
      margin-top: 30px;
      padding-top: 20px;
      border-top: 1px solid var(--border-soft);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      gap: 10px;
      font-size: 0.8rem;
    }

    @media (min-width: 768px) {
      .hide-sm {
        display: inline-flex;
      }
      .highlight-grid {
        grid-template-columns: repeat(4, minmax(0, 1fr));
      }
      .cards-grid.cols-2 {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .cards-grid.cols-3 {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .guide-grid {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }
      .footer-grid {
        grid-template-columns: 1.5fr 1fr 1fr 1fr;
      }
      .banner-cta {
        grid-template-columns: 1fr auto;
      }
    }

    @media (min-width: 960px) {
      .desktop-nav {
        display: flex;
      }
      .menu-toggle,
      .mobile-drawer {
        display: none !important;
      }
      .hero {
        padding: 72px 0 56px;
      }
      .hero-grid {
        grid-template-columns: 1.15fr 0.85fr;
        gap: 44px;
      }
    }
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>

  <header class="site-header">
    <div class="header-inner">
      <a class="brand" href="/" aria-label="Ping by DOT public website">
        <img src="/brand/ping-mark-lime.png" alt="Ping by DOT mark" width="34" height="34" />
        <span class="brand-wordmark">
          <span class="brand-name">Ping</span>
          <span class="brand-sub">BY DOT</span>
        </span>
      </a>

      <nav class="desktop-nav" aria-label="Primary website navigation">
        <a href="#why-ping">Why Ping</a>
        <a href="#features">Features</a>
        <a href="#download">Download</a>
        <a href="#install-instructions">Install Guide</a>
        <a href="#support">Support</a>
      </nav>

      <div class="header-actions">
        <a class="btn btn-secondary btn-compact hide-sm" href="${loginHref}">Log in</a>
        <a class="btn btn-primary btn-compact" href="${appHomeHref}">Open Web App</a>
        <button
          type="button"
          class="menu-toggle"
          id="menu-toggle"
          aria-expanded="false"
          aria-controls="mobile-drawer"
          aria-label="Toggle navigation menu"
        >
          Menu
        </button>
      </div>
    </div>

    <nav class="mobile-drawer" id="mobile-drawer" aria-label="Mobile website navigation">
      <a href="#why-ping">Why Ping</a>
      <a href="#features">Features &amp; Benefits</a>
      <a href="#download">Download Ping</a>
      <a href="#install-instructions">Installation Guide</a>
      <a href="${exploreHref}">Explore Ping App</a>
      <a href="${loginHref}">Log in to Ping</a>
      <a href="${signupHref}">Create Account</a>
    </nav>
  </header>

  <main id="main">
    <section class="hero">
      <div class="shell hero-grid">
        <div>
          <span class="eyebrow">
            <span class="live-dot" aria-hidden="true"></span>
            Social, Communication &amp; Discovery Network
          </span>
          <h1>Build in public. <span class="accent">Connect with purpose.</span></h1>
          <p class="hero-lead">
            Ping by DOT brings people, builders, creators, and communities into one focused network.
            Publish structured Pings and 24-hour Moments, talk in real-time Chats, collaborate in
            Hubs, follow verified Signals, and launch instantly on the web or mobile.
          </p>

          <div class="hero-actions">
            <a class="btn btn-primary" href="${appHomeHref}">Open Ping Web App →</a>
            <a class="btn btn-secondary" href="#download">Download Ping ↓</a>
            <a class="btn btn-outline" href="${signupHref}">Create Account</a>
          </div>

          <div class="hero-links" aria-label="Direct application shortcuts">
            <span>Jump straight into the app:</span>
            <a href="${exploreHref}">Explore</a>
            <a href="${chatsHref}">Chats</a>
            <a href="${profileHref}">Profile</a>
            <a href="${loginHref}">Sign in</a>
          </div>
        </div>

        <aside class="preview-card" aria-label="Inside the Ping application">
          <div class="preview-top">
            <span>PING APPLICATION · ${displayOriginHost}/app</span>
            <span>● LIVE WEB &amp; MOBILE</span>
          </div>
          <h2>One focused home for your network.</h2>
          <p>
            Public website at <strong>${displayOriginHost}</strong>. Full interactive Ping product
            at <strong>${displayOriginHost}/app</strong>.
          </p>
          <div class="preview-list">
            <div class="preview-item">
              <div class="preview-item-left">
                <strong>Structured Pings &amp; Public Links</strong>
                <span>Share updates, launches, offers, needs, and polls with rich share cards.</span>
              </div>
              <span class="pill-tag">Explore</span>
            </div>
            <div class="preview-item">
              <div class="preview-item-left">
                <strong>Direct Chats, Hubs &amp; Signals</strong>
                <span>Message 1-to-1, run group Hubs, and track institutional broadcasts.</span>
              </div>
              <span class="pill-tag">Inbox</span>
            </div>
            <div class="preview-item">
              <div class="preview-item-left">
                <strong>Clips, Moments &amp; Builder Profiles</strong>
                <span>Share short-form video Clips, 24h Moments, and your public founder profile.</span>
              </div>
              <span class="pill-tag">Profile</span>
            </div>
          </div>
        </aside>
      </div>
    </section>

    <section class="highlights" aria-label="Platform highlights">
      <div class="shell highlight-grid">
        <div class="highlight-item">
          <strong>Free Core Access</strong>
          <span>Pings, Chats, Hubs, Signals, Moments &amp; Clips free to use.</span>
        </div>
        <div class="highlight-item">
          <strong>Instant Web App</strong>
          <span>Launch directly at ${displayOriginHost}/app with zero wait.</span>
        </div>
        <div class="highlight-item">
          <strong>Signed Android APK</strong>
          <span>Verified v${PUBLIC_ANDROID_RELEASE.version} (${PUBLIC_ANDROID_RELEASE.channel}) build with SHA-256 checksum.</span>
        </div>
        <div class="highlight-item">
          <strong>iPhone &amp; Desktop PWA</strong>
          <span>Install straight from Safari, Chrome, or Edge in seconds.</span>
        </div>
      </div>
    </section>

    <section class="section" id="why-ping">
      <div class="shell">
        <div class="section-head">
          <span class="eyebrow">Why Ping</span>
          <h2>Built for <span class="accent">signal, real conversations, and momentum.</span></h2>
          <p>
            Most social platforms bury useful updates under noise and trap collaborators across
            disconnected tools. Ping unifies public discovery, structured intent, and private
            communication in one mobile-first network.
          </p>
        </div>

        <div class="cards-grid cols-3">
          <article class="card">
            <span class="kicker">PURPOSE</span>
            <h3>Turn updates into action</h3>
            <p>
              Publish what you are building, what you need, or what you can offer using structured
              Ping categories so the right collaborators and opportunities find you quickly.
            </p>
          </article>
          <article class="card">
            <span class="kicker">COMMUNICATION</span>
            <h3>Stay connected in real time</h3>
            <p>
              Move seamlessly from public discovery into direct Chats, voice notes, group Hubs, and
              official institutional Signals without switching apps.
            </p>
          </article>
          <article class="card">
            <span class="kicker">ACCESSIBILITY</span>
            <h3>Designed for everyday devices</h3>
            <p>
              Works smoothly across desktop and mobile browsers, installs cleanly as a Progressive
              Web App, and ships a verified signed Android release APK.
            </p>
          </article>
        </div>
      </div>
    </section>

    <section class="section" id="features">
      <div class="shell">
        <div class="section-head">
          <span class="eyebrow">Features &amp; Benefits</span>
          <h2>Everything inside <span class="accent">Ping by DOT.</span></h2>
          <p>
            Core communication and social discovery are always open on Standard accounts, with
            optional Builder Plus and Builder Pro capabilities as you scale.
          </p>
        </div>

        <div class="cards-grid cols-3">
          <article class="card">
            <span class="kicker">01 / PINGS</span>
            <h3>Structured Pings &amp; Share Cards</h3>
            <p>
              Share milestones, launches, needs, offers, ideas, polls, and rich media with clean
              public links (<span class="mono">/app/p/…</span>) that preview clearly anywhere.
            </p>
          </article>
          <article class="card">
            <span class="kicker">02 / CHATS &amp; INBOX</span>
            <h3>Private Chats &amp; Voice Notes</h3>
            <p>
              Have focused 1-to-1 and group conversations with voice messages, media sharing, and
              privacy-hardened delivery inside your Ping Inbox.
            </p>
          </article>
          <article class="card">
            <span class="kicker">03 / COMMUNITIES</span>
            <h3>Hubs &amp; Institutional Signals</h3>
            <p>
              Join or host topic-driven Community Hubs and follow verified Signals for curated
              announcements, grants, and real opportunities.
            </p>
          </article>
          <article class="card">
            <span class="kicker">04 / VIDEO &amp; STORIES</span>
            <h3>Clips &amp; 24-Hour Moments</h3>
            <p>
              Watch and publish persistent vertical Clips or share quick 24-hour Moments with
              followers and Close Circle audiences.
            </p>
          </article>
          <article class="card">
            <span class="kicker">05 / GROWTH</span>
            <h3>Builder Profiles, Learn &amp; DOT</h3>
            <p>
              Build a shareable profile (<span class="mono">/app/@username</span>), explore Ping
              Learn curricula, and track engagement analytics as your work grows.
            </p>
          </article>
          <article class="card">
            <span class="kicker">06 / SECURITY &amp; PRIVACY</span>
            <h3>Your Controls, Your Data</h3>
            <p>
              Sign in with Google or email, control profile visibility, mute or block accounts,
              export your data, and manage preferences anytime in Settings.
            </p>
          </article>
        </div>
      </div>
    </section>

    <section class="section" id="download">
      <div class="shell">
        <div class="section-head">
          <span class="eyebrow">Download &amp; Install Ping</span>
          <h2>Get Ping on <span class="accent">Android, iPhone, or Web.</span></h2>
          <p>
            Choose your platform below. Google Play Store and Apple App Store listings are not yet
            published—we never show fake store buttons, and every official install option below is
            verified and ready to use today.
          </p>
        </div>

        <div class="cards-grid cols-3">
          <!-- 1. Android CTA -->
          <article class="card card-featured" id="android-download">
            <div class="status-row">
              <span class="kicker">ANDROID</span>
              <span class="badge badge-live">Signed Release APK Available</span>
            </div>
            <h3>Download Ping for Android</h3>
            <p>
              Install the official Ping-signed Android APK directly on Android 7.0+ devices, or
              install instantly via Chrome PWA. Google Play Store listing is coming soon.
            </p>
            <div class="meta-box">
              <div><strong>Release:</strong> v${PUBLIC_ANDROID_RELEASE.version} (${PUBLIC_ANDROID_RELEASE.channel}) · ${PUBLIC_ANDROID_RELEASE.sizeLabel}</div>
              <div><strong>Package ID:</strong> <span class="mono">${PUBLIC_ANDROID_RELEASE.appId}</span></div>
              <div><strong>Minimum OS:</strong> ${PUBLIC_ANDROID_RELEASE.minAndroid}</div>
              <div>
                <strong>SHA-256:</strong>
                <span class="mono">${PUBLIC_ANDROID_RELEASE.sha256}</span>
              </div>
            </div>
            <div class="card-actions">
              <a
                class="btn btn-primary"
                href="${PUBLIC_ANDROID_RELEASE.downloadUrl}"
                download="ping-by-dot-v1.0.0-b1-release.apk"
              >
                Download Android APK (${PUBLIC_ANDROID_RELEASE.channel}) ↓
              </a>
              <button
                type="button"
                class="btn btn-secondary"
                id="copy-sha256-btn"
                data-sha256="${PUBLIC_ANDROID_RELEASE.sha256}"
              >
                Copy APK SHA-256 Checksum
              </button>
              <a class="btn btn-outline" href="${downloadHref}?ref=apex-website">
                Full Android Download Centre →
              </a>
            </div>
          </article>

          <!-- 2. iOS CTA -->
          <article class="card" id="ios-download">
            <div class="status-row">
              <span class="kicker">IPHONE &amp; IPAD (IOS)</span>
              <span class="badge badge-pending">App Store Not Yet Published</span>
            </div>
            <h3>Install Ping on iOS</h3>
            <p>
              Native iOS App Store and TestFlight builds are pending Apple Developer signing and
              review. Today, iPhone and iPad users get the full Ping app immediately via Safari
              Add to Home Screen (PWA).
            </p>
            <div class="meta-box">
              <div><strong>Current iOS Install:</strong> Safari → Share → Add to Home Screen</div>
              <div><strong>Bundle ID:</strong> <span class="mono">${PUBLIC_ANDROID_RELEASE.appId}</span></div>
              <div><strong>Native iOS Status:</strong> TestFlight early-access waitlist open</div>
            </div>
            <div class="card-actions">
              <a class="btn btn-primary" href="#ios-install-guide">
                iPhone &amp; iPad Install Guide ↓
              </a>
              <a class="btn btn-secondary" href="${downloadHref}#early-access-signup">
                Join iOS TestFlight Waitlist →
              </a>
              <a class="btn btn-outline" href="${appHomeHref}">
                Open Ping in Safari Now →
              </a>
            </div>
          </article>

          <!-- 3. Web App CTA -->
          <article class="card" id="web-app-access">
            <div class="status-row">
              <span class="kicker">WEB APPLICATION (PWA)</span>
              <span class="badge badge-live">Live Now</span>
            </div>
            <h3>Launch Ping Web App</h3>
            <p>
              Use the full Ping product immediately in any modern browser on mobile or desktop—with
              full authentication, real-time messaging, Explore, Hubs, Signals, and PWA install.
            </p>
            <div class="meta-box">
              <div><strong>Application URL:</strong> <span class="mono">${escapeHtml(publicWebsiteUrl(appHomeHref))}</span></div>
              <div><strong>Supported Browsers:</strong> Chrome, Safari, Edge, Firefox</div>
              <div><strong>Updates:</strong> Automatic with offline fallback support</div>
            </div>
            <div class="card-actions">
              <a class="btn btn-primary" href="${appHomeHref}">
                Open Ping Web App →
              </a>
              <a class="btn btn-secondary" href="${exploreHref}">
                Browse Explore Feed →
              </a>
              <a class="btn btn-outline" href="${downloadHref}">
                QR Code &amp; PWA Install Hub →
              </a>
            </div>
          </article>
        </div>

        <div class="guide-grid" id="install-instructions">
          <article class="card" id="android-install-guide">
            <span class="kicker">STEP-BY-STEP · ANDROID</span>
            <h3>How to install on Android</h3>
            <ol class="steps-list">
              <li>
                <strong>Direct Signed APK:</strong> Tap <em>Download Android APK</em> above, verify
                the SHA-256 checksum if desired, open the downloaded file, and allow installation
                from your browser when prompted.
              </li>
              <li>
                <strong>Instant Chrome PWA:</strong> Open <a class="accent" href="${appHomeHref}">${displayOriginHost}/app</a>
                in Google Chrome, tap the menu (⋮) and choose <strong>Install app</strong> or
                <strong>Add to Home screen</strong>.
              </li>
              <li>
                <strong>Sign in:</strong> Open Ping and continue with Google or email.
              </li>
            </ol>
          </article>

          <article class="card" id="ios-install-guide">
            <span class="kicker">STEP-BY-STEP · IPHONE &amp; IPAD</span>
            <h3>How to install on iOS</h3>
            <ol class="steps-list">
              <li>
                Open <a class="accent" href="${appHomeHref}">${displayOriginHost}/app</a> in
                <strong>Safari</strong> on your iPhone or iPad.
              </li>
              <li>
                Tap the <strong>Share</strong> button in Safari's toolbar, scroll down, and tap
                <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> to launch Ping full-screen like a native app, and optionally
                <a class="accent" href="${downloadHref}#early-access-signup">join the TestFlight waitlist</a>
                for native iOS beta notifications.
              </li>
            </ol>
          </article>

          <article class="card" id="desktop-install-guide">
            <span class="kicker">STEP-BY-STEP · DESKTOP</span>
            <h3>How to use on Desktop</h3>
            <ol class="steps-list">
              <li>
                Open <a class="accent" href="${appHomeHref}">${displayOriginHost}/app</a> in Chrome,
                Edge, Safari, or Firefox.
              </li>
              <li>
                Click the <strong>Install Ping</strong> icon in the address bar (Chrome/Edge) for a
                dedicated desktop app window, or bookmark <span class="mono">/app</span>.
              </li>
              <li>
                Sign in at <a class="accent" href="${loginHref}">${displayOriginHost}/app/login</a>
                or create a new account at <a class="accent" href="${signupHref}">${displayOriginHost}/app/signup</a>.
              </li>
            </ol>
          </article>
        </div>
      </div>
    </section>

    <section class="section" id="support">
      <div class="shell">
        <div class="banner-cta">
          <div>
            <span class="eyebrow">Ready to enter Ping?</span>
            <h2 style="margin-top: 12px;">Step into the live Ping application.</h2>
            <p>
              Explore public Pings right away, sign in to your chats and profile, or create a free
              Ping account in under a minute.
            </p>
          </div>
          <div class="banner-actions">
            <a class="btn btn-primary" href="${appHomeHref}">Launch Ping App →</a>
            <a class="btn btn-secondary" href="${loginHref}">Log in</a>
            <a class="btn btn-outline" href="${signupHref}">Sign up</a>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="shell">
      <div class="footer-grid">
        <div class="footer-col">
          <a class="brand" href="/" aria-label="Ping by DOT home">
            <img src="/brand/ping-mark-lime.png" alt="Ping by DOT mark" width="32" height="32" />
            <span class="brand-wordmark">
              <span class="brand-name">Ping</span>
              <span class="brand-sub">BY DOT</span>
            </span>
          </a>
          <p style="margin: 8px 0 0; max-width: 34ch;">
            Social, communication, and discovery network for builders and communities.
          </p>
        </div>

        <nav class="footer-col" aria-label="Application routes">
          <h3>Application</h3>
          <a href="${appHomeHref}">Open Ping App</a>
          <a href="${exploreHref}">Explore</a>
          <a href="${chatsHref}">Chats</a>
          <a href="${profileHref}">Profile</a>
          <a href="${settingsHref}">Settings</a>
        </nav>

        <nav class="footer-col" aria-label="Installation and account">
          <h3>Get Started</h3>
          <a href="#download">Download Ping</a>
          <a href="${downloadHref}">Download Centre &amp; QR</a>
          <a href="${loginHref}">Log in</a>
          <a href="${signupHref}">Create Account</a>
        </nav>

        <nav class="footer-col" aria-label="Legal and support">
          <h3>Legal &amp; Support</h3>
          <a href="${privacyHref}">Privacy Policy</a>
          <a href="${termsHref}">Terms of Service</a>
          <a href="mailto:support@justping.cv">support@justping.cv</a>
        </nav>
      </div>

      <div class="footer-bottom">
        <span>© ${year} Ping by DOT. All rights reserved.</span>
        <span>
          Public Website: <strong>${displayOriginHost}</strong> · Application:
          <a class="accent" href="${appHomeHref}">${displayOriginHost}/app</a>
        </span>
      </div>
    </div>
  </footer>

  <script>
    (function () {
      var toggle = document.getElementById("menu-toggle");
      var drawer = document.getElementById("mobile-drawer");
      if (toggle && drawer) {
        toggle.addEventListener("click", function () {
          var next = !drawer.classList.contains("open");
          drawer.classList.toggle("open", next);
          toggle.setAttribute("aria-expanded", String(next));
        });
        drawer.querySelectorAll("a").forEach(function (link) {
          link.addEventListener("click", function () {
            drawer.classList.remove("open");
            toggle.setAttribute("aria-expanded", "false");
          });
        });
        document.addEventListener("keydown", function (evt) {
          if (evt.key === "Escape" && drawer.classList.contains("open")) {
            drawer.classList.remove("open");
            toggle.setAttribute("aria-expanded", "false");
          }
        });
      }

      var copyBtn = document.getElementById("copy-sha256-btn");
      if (copyBtn) {
        var originalText = copyBtn.textContent;
        copyBtn.addEventListener("click", function () {
          var checksum = copyBtn.getAttribute("data-sha256") || "";
          if (!checksum) return;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(checksum).then(
              function () {
                copyBtn.textContent = "SHA-256 Copied ✓";
                setTimeout(function () {
                  copyBtn.textContent = originalText;
                }, 2200);
              },
              function () {
                copyBtn.textContent = "Copy manually from above";
              }
            );
          }
        });
      }
    })();
  </script>
</body>
</html>`;
}
