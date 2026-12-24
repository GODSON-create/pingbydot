import { CHRISTMAS_THEME_ENABLED } from "./christmas-theme";
import { SITE_NAME, SITE_ORIGIN, appPath, siteUrl } from "./site";

export interface FounderPageOptions {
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
 * Renders the dedicated Founder page for Dum Victor served at `https://justping.cv/founder`.
 * Preserves Ping's exact deep-emerald / lime / gold editorial design system and uses the
 * unmodified supplied founder photograph at `/brand/founder-dum-victor.jpg`.
 */
export function renderFounderPage(options: FounderPageOptions = {}): string {
  const canonicalOrigin = options.origin || SITE_ORIGIN;
  const canonicalUrl = new URL("/founder", canonicalOrigin).href;
  const homeUrl = new URL("/", canonicalOrigin).href;
  const exploreHref = appPath("/explore");
  const loginHref = appPath("/login");
  const signupHref = appPath("/signup");
  const downloadHref = appPath("/download");
  const privacyHref = appPath("/privacy");
  const termsHref = appPath("/terms");
  const founderPhotoUrl = siteUrl("/brand/founder-dum-victor.jpg");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Meet Dum Victor — Founder of Ping by DOT</title>
  <meta name="description" content="The vision behind Ping: Meet Dum Victor, founder of Ping by DOT. Your Dreams. Your World. Your Possibilities." />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="theme-color" content="#0D3428" />
  <meta property="og:type" content="profile" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:title" content="Meet Dum Victor — Founder of Ping by DOT" />
  <meta property="og:description" content="I believe everyone deserves a chance to become something more. The vision behind Ping." />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(founderPhotoUrl)}" />
  <link rel="icon" type="image/svg+xml" href="/brand/ping-icon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,600;12..96,700;12..96,800&family=Hanken+Grotesk:wght@400;500;600;700&display=swap" rel="stylesheet" />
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
          }
        } else {
          var stored = localStorage.getItem("ping-theme");
          if (stored === "christmas" && christmasEnabled) theme = "christmas";
          else if (stored === "dark") theme = "dark";
        }
      } catch (e) {}
      document.documentElement.dataset.siteTheme = theme;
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
    }
    a { color: inherit; text-decoration: none; }

    .page-frame { max-width: 1360px; margin: 0 auto; padding: 16px 16px 28px; }

    .hero-stage {
      position: relative;
      overflow: hidden;
      border-radius: 36px 36px 0 0;
      background:
        radial-gradient(circle at 82% 16%, rgba(199, 243, 107, 0.2), transparent 36%),
        radial-gradient(circle at 12% 76%, rgba(216, 182, 106, 0.14), transparent 40%),
        linear-gradient(155deg, #0d3428 0%, #124837 52%, #0b2c22 100%);
      color: #fff;
      padding: 22px 24px 64px;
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
      white-space: nowrap;
      flex-shrink: 0;
    }
    .brand-mark {
      width: 36px; height: 36px; border-radius: 11px;
      display: inline-flex; align-items: center; justify-content: center;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.2);
    }
    .brand-mark img { width: 28px; height: 28px; object-fit: contain; }
    .brand-sub {
      font-family: var(--sans); font-size: 10px; font-weight: 700;
      letter-spacing: 0.16em; color: var(--lime); text-transform: uppercase;
    }
    .nav-links {
      display: none; align-items: center; gap: 6px; padding: 5px;
      border-radius: 999px; background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.12); backdrop-filter: blur(10px);
    }
    .nav-links a {
      padding: 8px 15px; border-radius: 999px; font-size: 0.875rem; font-weight: 500;
      color: rgba(255, 255, 255, 0.86); transition: background 0.18s ease, color 0.18s ease;
    }
    .nav-links a:hover, .nav-links a[aria-current="page"] {
      background: rgba(255, 255, 255, 0.14); color: #fff;
    }
    .nav-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
    .nav-signin {
      display: none;
      font-size: 0.875rem;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.88);
      padding: 8px 12px;
      white-space: nowrap;
    }
    .nav-signin:hover { color: #fff; }
    .nav-join-desktop { display: none; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      border-radius: 999px; font-weight: 700; font-size: 0.92rem; padding: 12px 22px;
      border: 1px solid transparent; cursor: pointer; white-space: nowrap;
      transition: transform 0.16s ease, background 0.18s ease;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-lime { background: var(--lime); color: #0b261d; }
    .btn-lime:hover { background: var(--lime-hover); }
    .btn-outline-light {
      background: rgba(255, 255, 255, 0.08); color: #fff;
      border-color: rgba(255, 255, 255, 0.25);
    }
    .btn-dark { background: var(--emerald-900); color: #fff; }
    .btn-dark:hover { background: var(--emerald-800); }

    .founder-hero {
      position: relative; z-index: 10;
      max-width: 1120px; margin: 48px auto 0;
      display: grid; grid-template-columns: 1fr; gap: 36px; align-items: center;
    }
    .eyebrow {
      font-size: 0.78rem; font-weight: 700; letter-spacing: 0.16em;
      text-transform: uppercase; color: var(--lime); margin: 0 0 12px;
    }
    .founder-title {
      font-family: var(--display); font-weight: 800;
      font-size: clamp(2.4rem, 5.5vw, 4.2rem);
      line-height: 1.02; letter-spacing: -0.03em; margin: 0 0 16px;
    }
    .founder-role {
      font-size: 1.15rem; font-weight: 600; color: var(--gold); margin: 0 0 14px;
    }
    .founder-intro {
      font-size: 1.08rem; line-height: 1.65; color: rgba(255, 255, 255, 0.88);
      max-width: 540px; margin: 0 0 28px;
    }
    .founder-photo-wrap {
      border-radius: 28px; overflow: hidden;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.06);
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.35);
      aspect-ratio: 4 / 5; max-width: 420px; width: 100%; justify-self: center;
    }
    .founder-photo-wrap img {
      width: 100%; height: 100%; object-fit: cover; object-position: center 22%;
      display: block;
    }

    .white-sheet {
      background: var(--paper); border-radius: 0 0 36px 36px;
      padding: 56px 24px 40px;
    }
    .sheet-inner { max-width: 1180px; margin: 0 auto; }

    .story-section {
      max-width: 740px; margin: 0 auto;
    }
    .story-section h2 {
      font-family: var(--display); font-weight: 800;
      font-size: clamp(1.8rem, 3.6vw, 2.5rem);
      letter-spacing: -0.025em; line-height: 1.12; margin: 0 0 24px;
    }
    .story-section p {
      font-size: 1.06rem; line-height: 1.78; color: var(--muted); margin: 0 0 18px;
    }
    .story-signature {
      margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line);
      font-weight: 700; color: var(--ink);
    }
    .story-signature span {
      display: block; font-weight: 500; font-size: 0.92rem; color: var(--muted); margin-top: 2px;
    }

    .philosophy-band {
      margin: 64px 0; border-radius: 28px; padding: 48px 32px;
      background: linear-gradient(155deg, #0d3428 0%, #124837 60%, #0b2c22 100%);
      color: #fff; text-align: center;
    }
    .philosophy-band .eyebrow { color: var(--gold); }
    .philosophy-band blockquote {
      font-family: var(--display); font-weight: 700;
      font-size: clamp(1.35rem, 2.8vw, 2.05rem); line-height: 1.32;
      max-width: 760px; margin: 16px auto 24px; color: #fff;
    }
    .philosophy-band p {
      max-width: 600px; margin: 0 auto; font-size: 1.02rem; line-height: 1.7;
      color: rgba(255, 255, 255, 0.85);
    }

    .vision-grid {
      display: grid; grid-template-columns: 1fr; gap: 28px; align-items: center;
      background: var(--soft); border: 1px solid var(--line); border-radius: 28px;
      padding: 40px 32px; margin-bottom: 56px;
    }
    .vision-grid h2 {
      font-family: var(--display); font-weight: 800; font-size: clamp(1.6rem, 3vw, 2.2rem);
      margin: 0 0 16px; letter-spacing: -0.02em;
    }
    .vision-grid p {
      font-size: 1.02rem; line-height: 1.72; color: var(--muted); margin: 0 0 14px;
    }

    .connect-card {
      border-radius: 28px; border: 1px solid var(--line); background: #fff;
      padding: 44px 32px; text-align: center;
    }
    .connect-card h2 {
      font-family: var(--display); font-weight: 800; font-size: clamp(1.75rem, 3.2vw, 2.3rem);
      margin: 0 0 12px;
    }
    .connect-card p {
      font-size: 1.04rem; line-height: 1.65; color: var(--muted);
      max-width: 560px; margin: 0 auto 24px;
    }
    .connect-actions {
      display: flex; flex-wrap: wrap; justify-content: center; gap: 12px;
    }

    .site-footer {
      margin-top: 56px; padding-top: 24px; border-top: 1px solid var(--line);
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
    }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; font-size: 0.88rem; color: var(--muted); }
    .footer-links a:hover { color: var(--ink); }

    .menu-toggle {
      display: inline-flex; align-items: center; justify-content: center;
      width: 40px; height: 40px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.08); color: #fff; cursor: pointer;
    }
    .mobile-drawer {
      display: none; flex-direction: column; gap: 6px;
      margin: 14px auto 0; max-width: 1180px; padding: 14px;
      border-radius: 20px; background: rgba(8, 35, 27, 0.94);
      border: 1px solid rgba(255, 255, 255, 0.16); backdrop-filter: blur(12px);
      position: relative; z-index: 20;
    }
    .mobile-drawer.open { display: flex; }
    .mobile-drawer a {
      padding: 10px 14px; border-radius: 12px; font-weight: 600;
      font-size: 0.95rem; color: rgba(255, 255, 255, 0.92);
    }
    .mobile-drawer a:hover, .mobile-drawer a[aria-current="page"] {
      background: rgba(255, 255, 255, 0.12);
    }
    .site-theme-switcher {
      display: none; align-items: center; gap: 2px; padding: 3px;
      border-radius: 999px; background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.15);
    }
    .site-theme-btn {
      border: 0; border-radius: 999px; background: transparent;
      color: rgba(255, 255, 255, 0.8); padding: 6px 10px;
      font-size: 0.74rem; font-weight: 600; cursor: pointer;
    }
    .site-theme-btn[aria-pressed="true"] {
      background: #fff; color: var(--emerald-900);
    }
    .mobile-theme-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 10px 14px 4px; border-top: 1px solid rgba(255, 255, 255, 0.12);
      margin-top: 4px;
    }
    .mobile-theme-label { font-size: 0.82rem; color: rgba(255, 255, 255, 0.78); }
    .mobile-theme-pills { display: flex; gap: 4px; }

    /* Dark theme parity */
    html[data-site-theme="dark"] body { background: #050706; color: #f1f5f3; }
    html[data-site-theme="dark"] .hero-stage {
      background:
        radial-gradient(circle at 82% 16%, rgba(199, 243, 107, 0.14), transparent 36%),
        linear-gradient(155deg, #090c0a 0%, #0e1713 55%, #070a09 100%);
    }
    html[data-site-theme="dark"] .white-sheet { background: #0c110f; color: #f1f5f3; }
    html[data-site-theme="dark"] .story-section p,
    html[data-site-theme="dark"] .vision-grid p,
    html[data-site-theme="dark"] .connect-card p,
    html[data-site-theme="dark"] .footer-links { color: #a7b6b0; }
    html[data-site-theme="dark"] .story-signature { color: #f1f5f3; border-top-color: rgba(255,255,255,0.12); }
    html[data-site-theme="dark"] .vision-grid { background: #121a17; border-color: rgba(255,255,255,0.12); }
    html[data-site-theme="dark"] .connect-card { background: #111815; border-color: rgba(255,255,255,0.12); }
    html[data-site-theme="dark"] .connect-card a[href^="mailto:founder@aurion.live"]:not(.btn) { color: #c7f36b !important; }
    html[data-site-theme="dark"] .site-footer { border-top-color: rgba(255,255,255,0.12); }

    /* Christmas theme parity */
    html[data-site-theme="christmas"] body { background: #2d060a; }
    html[data-site-theme="christmas"] .hero-stage {
      background:
        radial-gradient(circle at 82% 16%, rgba(231, 181, 107, 0.24), transparent 36%),
        linear-gradient(155deg, #6b0e1a 0%, #8a1622 52%, #480911 100%);
    }
    html[data-site-theme="christmas"] .philosophy-band {
      background: linear-gradient(155deg, #6b0e1a 0%, #8a1622 60%, #480911 100%);
    }
    html[data-site-theme="christmas"] .btn-lime {
      background: #fff7ea; color: #6b0e1a;
    }
    html[data-site-theme="christmas"] .btn-lime:hover {
      background: #ffffff;
    }
    html[data-site-theme="christmas"] .site-theme-btn[aria-pressed="true"] {
      background: #fff7ea; color: #6b0e1a;
    }

    @media (min-width: 860px) {
      .nav-links { display: inline-flex; }
      .nav-signin, .nav-join-desktop { display: inline-flex; }
      .site-theme-switcher { display: inline-flex; }
      .menu-toggle, .mobile-drawer { display: none !important; }
      .founder-hero { grid-template-columns: 1.15fr 0.85fr; gap: 56px; }
      .founder-photo-wrap { justify-self: end; }
      .vision-grid { grid-template-columns: 1.2fr 0.8fr; padding: 48px 44px; }
      .hero-stage { padding: 26px 40px 76px; }
      .white-sheet { padding: 72px 40px 44px; }
    }

    @media (prefers-reduced-motion: no-preference) {
      .fade-up { animation: fadeUp 0.6s ease both; }
      @keyframes fadeUp {
        from { opacity: 0; transform: translateY(14px); }
        to { opacity: 1; transform: translateY(0); }
      }
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <section class="hero-stage" aria-label="Meet Dum Victor">
      <div class="hero-grid-bg" aria-hidden="true"></div>
      <header class="topbar">
        <a href="/" class="brand" aria-label="Ping by DOT">
          <span class="brand-mark">
            <img src="/brand/ping-icon.svg" alt="Ping" onerror="this.style.display='none'" />
          </span>
          <span>Ping</span>
          <span class="brand-sub">BY DOT</span>
        </a>
        <nav class="nav-links" aria-label="Primary navigation">
          <a href="/">Home</a>
          <a href="/#story">Why Ping</a>
          <a href="/founder" aria-current="page">The Founder</a>
          <a href="${escapeHtml(exploreHref)}">Explore</a>
          <a href="${escapeHtml(downloadHref)}">Download</a>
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
          <a href="${escapeHtml(signupHref)}" class="btn btn-lime nav-join-desktop" style="padding:9px 18px;font-size:0.86rem;">Join Ping</a>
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
        <a href="/">Home</a>
        <a href="/#story">Why Ping</a>
        <a href="/founder" aria-current="page">The Founder</a>
        <a href="${escapeHtml(exploreHref)}">Explore</a>
        <a href="${escapeHtml(downloadHref)}">Download</a>
        <a href="${escapeHtml(loginHref)}">Sign in</a>
        <a href="${escapeHtml(signupHref)}">Join Ping</a>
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

      <div class="founder-hero fade-up">
        <div>
          <p class="eyebrow">The Vision Behind Ping</p>
          <h1 class="founder-title">Meet Dum Victor.</h1>
          <p class="founder-role">Founder. Builder. Believer in what&apos;s possible.</p>
          <p class="founder-intro">
            I believe the world becomes a better place when more people have the opportunity to discover what they&apos;re capable of.
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:12px;">
            <a href="mailto:founder@aurion.live" class="btn btn-lime">Connect with Dum Victor</a>
            <a href="${escapeHtml(signupHref)}" class="btn btn-outline-light">Join Ping</a>
          </div>
        </div>
        <div class="founder-photo-wrap">
          <img
            src="/brand/founder-dum-victor.jpg"
            alt="Dum Victor, Founder of Ping"
            width="768"
            height="1024"
            loading="eager"
          />
        </div>
      </div>
    </section>

    <main class="white-sheet">
      <div class="sheet-inner">
        <article class="story-section fade-up">
          <h2>I believe everyone deserves a chance to become something more.</h2>
          <p>My name is Dum Victor, and I am the founder of Ping.</p>
          <p>I&apos;ve always been fascinated by what people can accomplish when they have the right opportunities, the right connections and the freedom to pursue what they believe in.</p>
          <p>But I&apos;ve also thought about how many brilliant ideas never get the chance to become anything.</p>
          <p>How many talented people remain undiscovered.<br />How many businesses never find the customers or partners they need.<br />How many people have ambitions bigger than the opportunities available to them.<br />And how many possibilities remain out of reach simply because the right people have never met.</p>
          <p>I believe that can change.</p>
          <p>I believe technology should do more than entertain us or help us communicate. It should bring people closer to the things they want to achieve.</p>
          <p>That belief is part of why I am building Ping.</p>
          <p>I want to create a world where people can express themselves, find their communities, build relationships, discover opportunities and move forward in life.</p>
          <p>A world where your background doesn&apos;t have to define your possibilities. Where your location doesn&apos;t have to limit your connections. Where an idea can find the people who believe in it.</p>
          <p>I know this is an enormous ambition. But I believe meaningful things are worth building, especially when they have the potential to improve people&apos;s lives.</p>
          <p>And I don&apos;t want to build that world alone.</p>
          <p>I want to build it with people who believe in possibilities, who want to create, contribute, grow and make a difference.</p>
          <p>That&apos;s the vision behind Ping.<br /><strong>Your Dreams. Your World. Your Possibilities.</strong></p>
          <div class="story-signature">
            — Dum Victor
            <span>Founder, Ping</span>
          </div>
        </article>

        <section class="philosophy-band fade-up" aria-label="Founder philosophy">
          <p class="eyebrow">The Bigger I Build, The More Lives I Can Change</p>
          <blockquote>
            &ldquo;If I make a million, I can help a thousand people.<br />
            If I make a billion, I can help a million people.<br />
            But when I make a trillion, I get to help a billion people.&rdquo;
          </blockquote>
          <p>
            I don&apos;t just want to be remembered for what I built, how much I made, or how successful I became. I want to be remembered for the lives I helped make better.
          </p>
        </section>

        <section class="vision-grid fade-up" aria-label="The bigger vision">
          <div>
            <h2>A billion lives. A world of possibilities.</h2>
            <p>I imagine a world where a billion people can connect, participate, discover possibilities and accomplish more than they could alone.</p>
            <p>Ping is one part of that ambition. I want to build something that becomes genuinely useful in people&apos;s everyday lives, something that grows with them and makes the world more accessible.</p>
            <p>This is bigger than a social platform to me. It is about what becomes possible when people are connected.</p>
          </div>
          <div style="border-radius:20px;background:#0d3428;color:#fff;padding:32px;text-align:center;">
            <p style="font-size:0.75rem;letter-spacing:0.16em;text-transform:uppercase;color:#c7f36b;font-weight:700;margin:0 0 8px;">Core Philosophy</p>
            <p style="font-family:var(--display);font-size:1.45rem;font-weight:800;line-height:1.25;margin:0;">
              The world has more possibilities when we&apos;re connected.
            </p>
          </div>
        </section>

        <section class="connect-card fade-up" aria-label="Connect with Dum Victor">
          <h2>Let&apos;s connect.</h2>
          <p>
            I&apos;d love to hear what you&apos;re building, what you believe in and what possibilities you see for the future.
          </p>
          <div class="connect-actions">
            <a href="mailto:founder@aurion.live" class="btn btn-dark">Connect with Dum Victor</a>
            <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Join Ping</a>
          </div>
          <p style="font-size:0.86rem;margin-top:16px;margin-bottom:0;">
            <a href="mailto:founder@aurion.live" style="text-decoration:underline;color:var(--ink);">founder@aurion.live</a>
          </p>
        </section>

        <footer class="site-footer">
          <div style="display:flex;align-items:center;gap:10px;">
            <strong style="font-family:var(--display);font-size:1.1rem;">Ping by DOT</strong>
            <span style="font-size:0.85rem;color:var(--muted);">© ${new Date().getFullYear()} justping.cv</span>
          </div>
          <nav class="footer-links" aria-label="Footer navigation">
            <a href="${escapeHtml(homeUrl)}">Home</a>
            <a href="${escapeHtml(canonicalUrl)}">The Founder</a>
            <a href="${escapeHtml(exploreHref)}">Explore</a>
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
      function closeDrawer() {
        if (!drawer || !menuBtn) return;
        drawer.classList.remove("open");
        menuBtn.setAttribute("aria-expanded", "false");
      }
      if (menuBtn && drawer) {
        menuBtn.addEventListener("click", function () {
          var isOpen = drawer.classList.toggle("open");
          menuBtn.setAttribute("aria-expanded", isOpen ? "true" : "false");
        });
        drawer.querySelectorAll("a").forEach(function (link) {
          link.addEventListener("click", closeDrawer);
        });
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape") closeDrawer();
        });
      }

      var christmasEnabled = ${CHRISTMAS_THEME_ENABLED ? "true" : "false"};
      var themeBtns = document.querySelectorAll("[data-set-site-theme]");
      function applyTheme(next, persist) {
        var resolved =
          next === "christmas" && christmasEnabled
            ? "christmas"
            : next === "dark"
              ? "dark"
              : "light";
        document.documentElement.dataset.siteTheme = resolved;
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) {
          meta.setAttribute(
            "content",
            resolved === "christmas" ? "#6B0E1A" : resolved === "dark" ? "#090C0A" : "#0D3428"
          );
        }
        themeBtns.forEach(function (b) {
          b.setAttribute("aria-pressed", b.getAttribute("data-set-site-theme") === resolved ? "true" : "false");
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
            existing.preset =
              resolved === "christmas"
                ? "christmas"
                : resolved === "light"
                  ? "light"
                  : existing.preset && existing.preset !== "christmas" && existing.preset !== "light"
                    ? existing.preset
                    : "obsidian";
            localStorage.setItem("ping-appearance-v2", JSON.stringify(existing));
          } catch (e) {}
        }
      }
      applyTheme(document.documentElement.dataset.siteTheme || "light", false);
      themeBtns.forEach(function (b) {
        b.addEventListener("click", function () {
          applyTheme(b.getAttribute("data-set-site-theme") || "light", true);
        });
      });
    })();
  </script>
</body>
</html>`;
}
