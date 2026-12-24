import { CHRISTMAS_THEME_ENABLED } from "./christmas-theme";
import { SITE_NAME, SITE_ORIGIN, appPath, siteUrl } from "./site";

export interface PingProductPageOptions {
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
 * Renders the dedicated `/ping` product page independent of the Africa campaign.
 * Shares Ping's deep-emerald / lime / gold design system, theme persistence,
 * and responsive mobile navigation with `/` and `/founder`.
 */
export function renderPingProductPage(options: PingProductPageOptions = {}): string {
  const canonicalOrigin = options.origin || SITE_ORIGIN;
  const canonicalUrl = new URL("/ping", canonicalOrigin).href;
  const ogImageUrl = siteUrl("/icons/icon-512.png");
  const exploreHref = appPath("/explore");
  const loginHref = appPath("/login");
  const signupHref = appPath("/signup");
  const downloadHref = appPath("/download");
  const privacyHref = appPath("/privacy");
  const termsHref = appPath("/terms");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>Ping — Communication, Discovery &amp; Distribution Platform</title>
  <meta name="description" content="Ping is a communication, discovery and distribution platform for people building businesses, projects, communities and institutions." />
  <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  <meta name="theme-color" content="#0D3428" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="${escapeHtml(SITE_NAME)}" />
  <meta property="og:title" content="Ping — Communication, Discovery &amp; Distribution Platform" />
  <meta property="og:description" content="Publish Pings, build Hubs, share Clips, host Live sessions, and connect in real time through Chats." />
  <meta property="og:url" content="${escapeHtml(canonicalUrl)}" />
  <meta property="og:image" content="${escapeHtml(ogImageUrl)}" />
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
      margin: 0; font-family: var(--sans); color: var(--ink);
      background: var(--emerald-950); -webkit-font-smoothing: antialiased; overflow-x: hidden;
    }
    a { color: inherit; text-decoration: none; }
    .page-frame { max-width: 1360px; margin: 0 auto; padding: 16px 16px 28px; }

    .hero-stage {
      position: relative; overflow: hidden; border-radius: 36px 36px 0 0;
      background:
        radial-gradient(circle at 82% 16%, rgba(199, 243, 107, 0.2), transparent 36%),
        radial-gradient(circle at 12% 76%, rgba(216, 182, 106, 0.14), transparent 40%),
        linear-gradient(155deg, #0d3428 0%, #124837 52%, #0b2c22 100%);
      color: #fff; padding: 22px 24px 68px;
    }
    .topbar {
      position: relative; z-index: 20; display: flex; align-items: center;
      justify-content: space-between; gap: 16px; max-width: 1180px; margin: 0 auto;
    }
    .brand {
      display: inline-flex; align-items: center; gap: 10px; font-family: var(--display);
      font-weight: 800; font-size: 1.25rem; letter-spacing: -0.02em; white-space: nowrap; flex-shrink: 0;
    }
    .brand-mark {
      width: 36px; height: 36px; border-radius: 11px; display: inline-flex;
      align-items: center; justify-content: center;
      background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.2);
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
      color: rgba(255, 255, 255, 0.86);
    }
    .nav-links a:hover, .nav-links a[aria-current="page"] {
      background: rgba(255, 255, 255, 0.14); color: #fff;
    }
    .nav-actions { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
    .nav-signin {
      display: none; font-size: 0.875rem; font-weight: 600;
      color: rgba(255, 255, 255, 0.88); padding: 8px 12px; white-space: nowrap;
    }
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
      background: rgba(255, 255, 255, 0.08); color: #fff; border-color: rgba(255, 255, 255, 0.25);
    }
    .btn-dark { background: var(--emerald-900); color: #fff; }
    .menu-toggle {
      display: inline-flex; align-items: center; justify-content: center;
      width: 40px; height: 40px; border-radius: 12px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.08); color: #fff; cursor: pointer;
    }
    .mobile-drawer {
      display: none; flex-direction: column; gap: 6px; margin: 14px auto 0;
      max-width: 1180px; padding: 14px; border-radius: 20px;
      background: rgba(8, 35, 27, 0.94); border: 1px solid rgba(255, 255, 255, 0.16);
    }
    .mobile-drawer.open { display: flex; }
    .mobile-drawer a {
      padding: 10px 14px; border-radius: 12px; font-weight: 600;
      font-size: 0.95rem; color: rgba(255, 255, 255, 0.92);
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
    .site-theme-btn[aria-pressed="true"] { background: #fff; color: var(--emerald-900); }
    .mobile-theme-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: 10px; padding: 10px 14px 4px; border-top: 1px solid rgba(255, 255, 255, 0.12);
    }
    .mobile-theme-label { font-size: 0.82rem; color: rgba(255, 255, 255, 0.78); }
    .mobile-theme-pills { display: flex; gap: 4px; }

    .hero-copy { max-width: 820px; margin: 56px auto 0; text-align: center; }
    .eyebrow {
      font-size: 0.78rem; font-weight: 700; letter-spacing: 0.16em;
      text-transform: uppercase; color: var(--lime); margin: 0 0 14px;
    }
    .hero-title {
      font-family: var(--display); font-weight: 800;
      font-size: clamp(2.4rem, 5.5vw, 4.2rem);
      line-height: 1.02; letter-spacing: -0.03em; margin: 0 0 18px;
    }
    .hero-lead {
      font-size: 1.1rem; line-height: 1.6; color: rgba(255, 255, 255, 0.88);
      max-width: 640px; margin: 0 auto 28px;
    }
    .hero-ctas { display: flex; flex-wrap: wrap; justify-content: center; gap: 12px; }

    .white-sheet {
      background: var(--paper); border-radius: 0 0 36px 36px; padding: 56px 24px 40px;
    }
    .sheet-inner { max-width: 1180px; margin: 0 auto; }
    .section-head { max-width: 720px; margin: 0 auto 36px; text-align: center; }
    .section-head h2 {
      font-family: var(--display); font-weight: 800;
      font-size: clamp(1.8rem, 3.6vw, 2.6rem); letter-spacing: -0.025em; margin: 0 0 12px;
    }
    .section-head p { font-size: 1.04rem; line-height: 1.6; color: var(--muted); margin: 0; }

    .capability-grid {
      display: grid; grid-template-columns: 1fr; gap: 18px;
    }
    .capability-card {
      border-radius: 24px; border: 1px solid var(--line); background: var(--soft);
      padding: 28px 24px;
    }
    .capability-tag {
      font-size: 0.74rem; font-weight: 700; letter-spacing: 0.14em;
      text-transform: uppercase; color: var(--emerald-600); margin: 0 0 10px;
    }
    .capability-card h3 {
      font-family: var(--display); font-weight: 800; font-size: 1.3rem; margin: 0 0 10px;
    }
    .capability-card p { font-size: 0.96rem; line-height: 1.6; color: var(--muted); margin: 0; }

    .cta-band {
      margin-top: 52px; border-radius: 28px; padding: 48px 28px; text-align: center;
      background: linear-gradient(155deg, #0d3428 0%, #124837 60%, #0b2c22 100%); color: #fff;
    }
    .cta-band h2 {
      font-family: var(--display); font-weight: 800;
      font-size: clamp(1.7rem, 3.2vw, 2.4rem); margin: 0 0 12px;
    }
    .cta-band p {
      font-size: 1.02rem; line-height: 1.6; color: rgba(255, 255, 255, 0.85);
      max-width: 580px; margin: 0 auto 24px;
    }
    .site-footer {
      margin-top: 56px; padding-top: 24px; border-top: 1px solid var(--line);
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px;
    }
    .footer-links { display: flex; flex-wrap: wrap; gap: 16px; font-size: 0.88rem; color: var(--muted); }

    html[data-site-theme="dark"] body { background: #050706; color: #f1f5f3; }
    html[data-site-theme="dark"] .hero-stage {
      background: linear-gradient(155deg, #090c0a 0%, #0e1713 55%, #070a09 100%);
    }
    html[data-site-theme="dark"] .white-sheet { background: #0c110f; color: #f1f5f3; }
    html[data-site-theme="dark"] .capability-card { background: #121a17; border-color: rgba(255,255,255,0.12); }
    html[data-site-theme="dark"] .capability-card p,
    html[data-site-theme="dark"] .section-head p,
    html[data-site-theme="dark"] .footer-links { color: #a7b6b0; }
    html[data-site-theme="dark"] .site-footer { border-top-color: rgba(255,255,255,0.12); }

    html[data-site-theme="christmas"] body { background: #2d060a; }
    html[data-site-theme="christmas"] .hero-stage,
    html[data-site-theme="christmas"] .cta-band {
      background: linear-gradient(155deg, #6b0e1a 0%, #8a1622 52%, #480911 100%);
    }
    html[data-site-theme="christmas"] .btn-lime,
    html[data-site-theme="christmas"] .site-theme-btn[aria-pressed="true"] {
      background: #fff7ea; color: #6b0e1a;
    }

    @media (min-width: 720px) {
      .capability-grid { grid-template-columns: repeat(2, 1fr); }
    }
    @media (min-width: 860px) {
      .nav-links, .nav-signin, .nav-join-desktop, .site-theme-switcher { display: inline-flex; }
      .menu-toggle, .mobile-drawer { display: none !important; }
    }
    @media (min-width: 1024px) {
      .capability-grid { grid-template-columns: repeat(4, 1fr); }
    }
  </style>
</head>
<body>
  <div class="page-frame">
    <section class="hero-stage" aria-label="Ping Product Overview">
      <header class="topbar">
        <a href="/" class="brand" aria-label="Ping by DOT">
          <span class="brand-mark"><img src="/brand/ping-icon.svg" alt="Ping" /></span>
          <span>Ping</span>
          <span class="brand-sub">BY DOT</span>
        </a>
        <nav class="nav-links" aria-label="Primary navigation">
          <a href="/">Campaign</a>
          <a href="/ping" aria-current="page">Product</a>
          <a href="/founder">The Founder</a>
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
          <button type="button" class="menu-toggle" id="mobile-menu-btn" aria-expanded="false" aria-controls="mobile-drawer" aria-label="Toggle navigation menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <line x1="4" y1="7" x2="20" y2="7" /><line x1="4" y1="12" x2="20" y2="12" /><line x1="4" y1="17" x2="20" y2="17" />
            </svg>
          </button>
        </div>
      </header>

      <nav id="mobile-drawer" class="mobile-drawer" aria-label="Mobile navigation">
        <a href="/">Campaign</a>
        <a href="/ping" aria-current="page">Product</a>
        <a href="/founder">The Founder</a>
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

      <div class="hero-copy">
        <p class="eyebrow">The Ping Platform</p>
        <h1 class="hero-title">Communication, discovery and distribution in one place.</h1>
        <p class="hero-lead">
          Ping connects everyday people, builders, creators and institutions through public Pings, communities, short-form Clips, Live sessions and real-time Chats.
        </p>
        <div class="hero-ctas">
          <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Create your Ping account</a>
          <a href="${escapeHtml(exploreHref)}" class="btn btn-outline-light">Explore public Pings</a>
        </div>
      </div>
    </section>

    <main class="white-sheet">
      <div class="sheet-inner">
        <div class="section-head">
          <h2>Built for real work, real people and real reach.</h2>
          <p>Approachable for anyone joining today. Powerful enough for builders, communities and institutions operating at scale.</p>
        </div>

        <div class="capability-grid">
          <article class="capability-card">
            <p class="capability-tag">Pings</p>
            <h3>Publish clearly</h3>
            <p>Share ideas, milestones, questions and opportunities as structured public Pings designed to be discovered.</p>
          </article>
          <article class="capability-card">
            <p class="capability-tag">Hubs</p>
            <h3>Build communities</h3>
            <p>Organise members around shared goals, projects and industries with dedicated spaces and discussions.</p>
          </article>
          <article class="capability-card">
            <p class="capability-tag">Clips</p>
            <h3>Share short-form video</h3>
            <p>Show your work, tell your story and reach new audiences with fast, mobile-first video Clips.</p>
          </article>
          <article class="capability-card">
            <p class="capability-tag">Live &amp; Chats</p>
            <h3>Connect in real time</h3>
            <p>Host interactive Live sessions with co-hosts and continue conversations directly in Ping Chats.</p>
          </article>
        </div>

        <section class="cta-band" aria-label="Get started on Ping">
          <h2>Build your public identity and distribution network.</h2>
          <p>Start free. Publish your first Ping, join a Hub and connect with people moving forward.</p>
          <div class="hero-ctas">
            <a href="${escapeHtml(signupHref)}" class="btn btn-lime">Join Ping free</a>
            <a href="/" class="btn btn-outline-light">View What&apos;s Your Dream Africa</a>
          </div>
        </section>

        <footer class="site-footer">
          <div style="font-weight:700;font-family:var(--display);">Ping <span style="color:var(--emerald-600);">by DOT</span></div>
          <nav class="footer-links" aria-label="Footer navigation">
            <a href="/">Campaign</a>
            <a href="/ping">Product</a>
            <a href="/founder">The Founder</a>
            <a href="${escapeHtml(exploreHref)}">Explore</a>
            <a href="${escapeHtml(downloadHref)}">Download</a>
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
          meta.setAttribute("content", resolved === "christmas" ? "#6B0E1A" : resolved === "dark" ? "#090C0A" : "#0D3428");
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
            existing.preset = resolved === "christmas" ? "christmas" : resolved === "light" ? "light" : "obsidian";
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
