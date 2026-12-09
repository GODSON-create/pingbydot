import exploreArtwork from "../assets/marketing/explore.asset.json";
import profileArtwork from "../assets/marketing/profile.asset.json";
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

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="theme-color" content="#fdfefd" />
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
      --bg: #fdfefd; --surface: #ffffff; --ink: #182723; --muted: #566762;
      --forest: #173c32; --lime: #c7f36b; --lime-ink: #14291e;
      --border: #e1e8e5; --soft: #f4f7f5; --blue: #edf5fc;
      --halo: linear-gradient(180deg, var(--bg), var(--blue) 65%, var(--bg));
      --shadow: 0 22px 64px -24px #183c3226, 0 2px 10px #183c3208;
      --font-display: "Bricolage Grotesque", sans-serif;
      --font-sans: "Hanken Grotesk", sans-serif;
      color-scheme: light;
    }
    *, *::before, *::after { box-sizing: border-box; }
    html { scroll-behavior: smooth; scroll-padding-top: 90px; }
    body { margin: 0; background: var(--bg); color: var(--ink); font-family: var(--font-sans); line-height: 1.6; -webkit-font-smoothing: antialiased; }
    a { color: inherit; text-decoration: none; }
    a, button, summary { -webkit-tap-highlight-color: transparent; }
    :focus-visible { outline: 3px solid var(--forest); outline-offset: 5px; }
    img { display: block; max-width: 100%; height: auto; }
    h1,h2,h3 { font-family: var(--font-display); letter-spacing: 0; line-height: 1.12; margin: 0; }
    p { margin: 0; }
    .shell { width: min(1120px, calc(100% - 48px)); margin-inline: auto; }
    .skip-link { position: fixed; top: 12px; left: 16px; z-index: 100; padding: 10px 18px; background: var(--lime); transform: translateY(-160%); }
    .skip-link:focus { transform: none; }
    .site-header { background: var(--bg); border-bottom: 1px solid var(--border); }
    .header-inner { display: grid; grid-template-columns: minmax(0,1fr) auto; align-items: center; min-height: 84px; gap: 24px; }
    .brand { display: inline-flex; align-items: center; gap: 10px; width: fit-content; flex-shrink: 0; }
    .brand img { width: 34px; height: 34px; }
    .brand-name { font-family: var(--font-display); font-size: 25px; font-weight: 800; }
    .brand-sub { font-size: 10px; font-weight: 700; margin-left: 5px; color: var(--muted); }
    .desktop-nav { display: none; align-items: center; gap: 30px; color: var(--muted); font-size: 14px; }
    .desktop-nav a:hover, .footer a:hover, .text-link:hover { color: var(--forest); text-decoration: underline; text-underline-offset: 5px; }
    .header-actions { display: flex; align-items: center; gap: 20px; }
    .login-link { font-size: 14px; }
    .btn { display: inline-flex; min-height: 48px; align-items: center; justify-content: center; gap: 12px; padding: 12px 24px; border-radius: 8px; border: 1px solid transparent; font: 600 15px/1.4 var(--font-sans); transition: background .18s, box-shadow .18s; cursor: pointer; }
    .btn-primary { background: var(--forest); color: var(--surface); }
    .btn-primary:hover { box-shadow: var(--shadow); background: var(--ink); }
    .btn-secondary { background: var(--surface); border-color: var(--border); color: var(--ink); }
    .btn-secondary:hover { background: var(--soft); }
    .btn-lime { background: var(--lime); color: var(--lime-ink); }
    .btn-lime:hover { box-shadow: var(--shadow); }
    .btn svg, .feature-strip svg { width: 19px; height: 19px; flex-shrink: 0; }
    .menu-toggle { display: none; align-items: center; justify-content: center; width: 44px; height: 44px; border: 1px solid var(--border); border-radius: 8px; color: var(--ink); background: var(--surface); cursor: pointer; }
    .menu-toggle svg { width: 22px; height: 22px; }
    .mobile-drawer { display: none; padding-bottom: 20px; }
    .mobile-drawer.open { display: grid; }
    .mobile-drawer a { min-height: 44px; padding-block: 10px; }
    .hero { padding-top: 64px; text-align: center; background: var(--halo); }
    .hero h1 { font-size: 64px; font-weight: 700; }
    .hero h1 span { display: block; }
    .hero-lead { max-width: 550px; margin: 22px auto 0; color: var(--muted); font-size: 18px; line-height: 1.65; }
    .hero-actions { display: flex; justify-content: center; flex-wrap: wrap; gap: 12px; margin: 26px 0 44px; }
    .product-visual { display: block; border: 1px solid var(--border); border-radius: 8px; overflow: hidden; box-shadow: var(--shadow); background: var(--surface); }
    .hero .product-visual { max-width: 1000px; margin-inline: auto; }
    .product-visual img { width: 100%; aspect-ratio: 1440 / 1000; object-fit: contain; }
    .visual-caption { margin-top: 14px; font-size: 13px; color: var(--muted); }
    .feature-strip { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: 48px; row-gap: 20px; padding: 40px 0; border-bottom: 1px solid var(--border); }
    .feature-strip a { display: flex; align-items: center; gap: 10px; font-size: 14px; font-weight: 600; }
    .feature-strip svg { color: var(--forest); }
    .intro { text-align: center; padding: 88px 0 32px; }
    .intro h2 { font-size: 40px; max-width: 650px; margin: auto; }
    .intro p { max-width: 530px; margin: 20px auto 0; color: var(--muted); font-size: 17px; }
    .editorial { display: grid; gap: 36px; padding: 64px 0 88px; align-items: center; }
    .editorial-copy h2 { font-size: 36px; max-width: 390px; }
    .editorial-copy p { color: var(--muted); margin: 20px 0; max-width: 380px; font-size: 17px; }
    .text-link { display: inline-flex; align-items: center; gap: 10px; min-height: 44px; font-weight: 600; color: var(--forest); }
    .text-link svg { width: 18px; height: 18px; }
    .community-band { background: var(--soft); padding: 76px 0; }
    .community-inner { display: grid; gap: 40px; align-items: start; }
    .community-inner h2 { font-size: 36px; max-width: 430px; }
    .community-inner p { font-size: 17px; color: var(--muted); margin-bottom: 18px; max-width: 450px; }
    .closing { text-align: center; padding: 96px 0 80px; }
    .closing h2 { font-size: 44px; }
    .closing p { color: var(--muted); margin: 20px auto 28px; max-width: 470px; font-size: 17px; }
    .download-details { margin: 0 auto 64px; max-width: 700px; border-block: 1px solid var(--border); padding: 20px 0; color: var(--muted); }
    .download-details summary { cursor: pointer; font-weight: 600; color: var(--ink); min-height: 44px; }
    .download-details h3 { font-size: 20px; color: var(--ink); margin: 24px 0 10px; }
    .download-details p { font-size: 14px; margin-bottom: 12px; }
    .checksum { overflow-wrap: anywhere; font-family: monospace; font-variant-numeric: tabular-nums; }
    .footer { border-top: 1px solid var(--border); padding: 36px 0 max(30px,env(safe-area-inset-bottom)); }
    .footer-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 24px; }
    .footer nav { display: flex; flex-wrap: wrap; gap: 24px; font-size: 14px; color: var(--muted); }
    .footer-bottom { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 16px; color: var(--muted); font-size: 12px; margin-top: 30px; }
    @media(min-width: 960px) { .header-inner { grid-template-columns: 1fr auto 1fr; } .header-actions { justify-content: flex-end; } .desktop-nav { display: flex; } .editorial { grid-template-columns: 0.85fr 1.4fr; gap: 64px; } .editorial.reverse { grid-template-columns: 1.4fr .85fr; } .reverse .editorial-copy { order: 2; } .community-inner { grid-template-columns: 1fr 1fr; gap: 100px; } }
    @media(max-width: 959px) { .menu-toggle { display: flex; } .login-link { display: none; } .hero h1 { font-size: 52px; } .editorial-copy h2, .editorial-copy p { max-width: 580px; } }
    @media(max-width: 600px) { .shell { width: calc(100% - 36px); } .header-inner { min-height: 76px; gap: 12px; } .header-actions { gap: 8px; } .header-actions .btn { padding: 10px 14px; font-size: 13px; min-height: 44px; } .brand-name { font-size: 22px; } .brand-sub { display: none; } .hero { padding-top: 48px; } .hero h1 { font-size: 38px; } .hero-lead { font-size: 16px; margin-top: 20px; } .hero-actions { margin: 24px 0 32px; gap: 10px; } .hero-actions .btn { padding-inline: 18px; font-size: 14px; } .feature-strip { justify-content: flex-start; column-gap: 25px; padding-block: 28px; } .feature-strip a { width: calc(50% - 13px); font-size: 13px; } .intro { padding: 60px 0 12px; } .intro h2 { font-size: 30px; } .intro p { font-size: 16px; } .editorial { padding: 44px 0 56px; gap: 24px; } .editorial-copy h2, .community-inner h2 { font-size: 30px; } .editorial-copy p, .community-inner p { font-size: 16px; } .community-band { padding: 52px 0; } .community-inner { gap: 24px; } .closing { padding: 64px 0 48px; } .closing h2 { font-size: 34px; } .footer nav { gap: 16px; } }
    @media(prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { transition: none !important; animation: none !important; } }
  </style>
</head>
<body>
  <a class="skip-link" href="#main">Skip to main content</a>
  <header class="site-header">
    <div class="shell header-inner">
      <a class="brand" href="/" aria-label="Ping home"><img src="/brand/ping-mark-lime.png" alt="" width="34" height="34" /><span class="brand-name">Ping<span class="brand-sub">BY DOT</span></span></a>
      <nav class="desktop-nav" aria-label="Primary navigation"><a href="#why-ping">Why Ping</a><a href="#features">Inside Ping</a><a href="#communities">Communities</a></nav>
      <div class="header-actions"><a class="login-link" href="${loginHref}">Log in</a><a class="btn btn-primary" href="${appHomeHref}">Open Ping</a><button class="menu-toggle" id="menu-toggle" aria-label="Open navigation" aria-controls="mobile-drawer" aria-expanded="false" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button></div>
    </div>
    <nav class="shell mobile-drawer" id="mobile-drawer" aria-label="Mobile navigation" inert><a href="#why-ping">Why Ping</a><a href="#features">Inside Ping</a><a href="#communities">Communities</a><a href="${loginHref}">Log in</a><a href="${signupHref}">Create account</a></nav>
  </header>
  <main id="main">
    <section class="hero" aria-labelledby="hero-title">
      <div class="shell">
        <h1 id="hero-title">Have an idea?<span>Build it with Ping.</span></h1>
        <p class="hero-lead">A communication platform and network for builders. Share what you’re building, discover your people, and start a conversation.</p>
        <div class="hero-actions"><a class="btn btn-primary" href="${signupHref}">Start building ${arrow()}</a><a class="btn btn-secondary" href="${exploreHref}">Explore Ping</a></div>
        <a class="product-visual" href="${exploreHref}" aria-label="Explore the Ping app shown in this screenshot"><img src="${exploreArtwork.url}" width="1440" height="1000" alt="Ping Explore with builder profiles, Moments, and links to Pings and Hubs" fetchpriority="high" /></a>
        <p class="visual-caption">A look inside Ping. Real builders, real work.</p>
      </div>
    </section>
    <nav class="shell feature-strip" aria-label="Discover Ping features">
      <a href="${exploreHref}">${icon("ping")} Share Pings</a><a href="${exploreHref}?filter=people">${icon("people")} Find builders</a><a href="${chatsHref}">${icon("chat")} Start conversations</a><a href="${appPath("/hubs")}">${icon("hub")} Join Hubs</a>
    </nav>
    <section class="shell intro" id="why-ping"><h2>Good ideas grow<br />when people connect.</h2><p>A first idea. A work in progress. A question you can’t quite answer. Bring it to people who are building, too.</p></section>
    <section class="shell editorial" id="features" aria-labelledby="share-title">
      <div class="editorial-copy"><h2 id="share-title">Let people see<br />what you’re building.</h2><p>Share an idea, a milestone, or what you need next as a Ping. Every public Ping has a link you can share beyond your network.</p><a class="text-link" href="${exploreHref}?filter=pings">Discover public Pings ${arrow()}</a></div>
      <a class="product-visual" href="${appPath("/@billchijindu")}" aria-label="Visit the builder profile shown"><img src="${profileArtwork.url}" width="1440" height="1000" loading="lazy" decoding="async" alt="A real builder profile on Ping, showing their project updates and public Pings" /></a>
    </section>
    <section class="shell editorial reverse" aria-labelledby="people-title">
      <div class="editorial-copy"><h2 id="people-title">Find the people<br />behind the ideas.</h2><p>Discover builders through their work. Follow their progress, explore their public profiles, and join the conversation on their Pings.</p><a class="text-link" href="${exploreHref}?filter=people">Meet other builders ${arrow()}</a></div>
      <a class="product-visual" href="${exploreHref}?filter=people" aria-label="Discover builders in Ping"><img src="${exploreArtwork.url}" width="1440" height="1000" loading="lazy" decoding="async" alt="The Ping discovery screen with real builder profiles and a Follow action" /></a>
    </section>
    <section class="community-band" id="communities"><div class="shell community-inner"><h2>A place for your people<br />to build together.</h2><div><p>Hubs bring teams, schools, and communities into shared spaces. Start a group, exchange ideas, and keep the conversation going.</p><a class="text-link" href="${appPath("/hubs")}">Explore Hubs ${arrow()}</a></div></div></section>
    <section class="shell closing"><h2>Your next chapter<br />starts with a Ping.</h2><p>Bring what you’re working on. Find someone to build with.</p><a class="btn btn-lime" href="${signupHref}">Start building ${arrow()}</a></section>
    <div class="shell" id="download"><details class="download-details"><summary>Prefer Ping on your phone? Explore installation options.</summary>
      <h3>Download Ping for Android</h3><p>Direct Android release v${PUBLIC_ANDROID_RELEASE.version}. ${PUBLIC_ANDROID_RELEASE.minAndroid}. For current installation options, visit the download centre.</p><a class="text-link" href="${PUBLIC_ANDROID_RELEASE.downloadUrl}">Download Android APK ${arrow()}</a><p>Release checksum: <span class="checksum">${PUBLIC_ANDROID_RELEASE.sha256}</span></p>
      <h3>Install Ping on iOS</h3><p>Open Ping in Safari and use Share → Add to Home Screen. App Store Not Yet Published. Native iOS distribution is pending Apple signing and review; a TestFlight download is not currently available.</p>
      <h3>Launch Ping Web App</h3><p>Use Ping in your browser, on mobile or desktop.</p><a class="text-link" href="${downloadHref}">All installation options ${arrow()}</a>
    </details></div>
  </main>
  <footer class="footer"><div class="shell"><div class="footer-top"><a class="brand" href="/" aria-label="Ping home"><img src="/brand/ping-mark-lime.png" alt="" width="34" height="34" /><span class="brand-name">Ping<span class="brand-sub">BY DOT</span></span></a><nav aria-label="Footer navigation"><a href="${appHomeHref}">Open Ping</a><a href="${profileHref}">Profile</a><a href="${settingsHref}">Settings</a><a href="${downloadHref}">Get the app</a><a href="${privacyHref}">Privacy</a><a href="${termsHref}">Terms</a><a href="mailto:support@justping.cv">Contact</a></nav></div><div class="footer-bottom"><span>© ${year} Ping by DOT</span><span>People innovate, nations grow.</span></div></div></footer>
  <script>
    (function () {
      var toggle = document.getElementById('menu-toggle');
      var drawer = document.getElementById('mobile-drawer');
      if (!toggle || !drawer) return;
      function setOpen(open) {
        if (!open && drawer.contains(document.activeElement)) toggle.focus();
        drawer.classList.toggle('open', open);
        drawer.inert = !open;
        toggle.setAttribute('aria-expanded', String(open));
        toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
      }
      toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
      drawer.querySelectorAll('a').forEach(function (link) { link.addEventListener('click', function () { setOpen(false); }); });
      document.addEventListener('keydown', function (event) { if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') { setOpen(false); toggle.focus(); } });
      window.matchMedia('(min-width: 960px)').addEventListener('change', function (event) { if (event.matches) setOpen(false); });
    })();
  </script>
</body>
</html>`;
}

function arrow(): string {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>';
}

function icon(kind: "ping" | "people" | "chat" | "hub"): string {
  const paths = {
    ping: '<path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M5.6 18.4l2.1-2.1m8.6-8.6 2.1-2.1"/><circle cx="12" cy="12" r="4"/>',
    people:
      '<circle cx="9" cy="7" r="3"/><path d="M3 21v-3a6 6 0 0 1 12 0v3m1-17a3 3 0 0 1 0 6m2 5a5 5 0 0 1 3 4v2"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9H13a8.5 8.5 0 0 1 8 8v.5Z"/>',
    hub: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 3v18M3 8h18M12 12h5m-5 4h5"/>',
  };
  return (
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    paths[kind] +
    "</svg>"
  );
}
