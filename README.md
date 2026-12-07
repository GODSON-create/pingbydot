# Ping — Public Marketing Website (`gh-pages`)

The public-facing consumer marketing and Android download website for Ping, hosted on GitHub Pages (`gh-pages` branch) and kept strictly distinct from the live Ping web application at `https://www.justping.cv/app`.

## Site Structure
- `index.html`: Consumer marketing homepage covering product explanations, Features & Benefits, Account Tiers (Standard Silver, Builder Plus Green, Builder Pro Gold with official SVG badges), Founding 10K Programme overview, direct Download Ping section, Founder story, and Privacy/Terms/Support links.
- `install.html`: Dedicated Android APK download, SHA-256 verification and step-by-step installation guide plus Web/PWA access.
- `investors.html`: Separated strategic partner and investor overview (kept off the consumer landing page).
- `assets/badges/`: Official scalable SVG account-tier badges (`tier-standard-silver.svg`, `tier-builder-plus-green.svg`, `tier-builder-pro-gold.svg`).
- `downloads/ping-by-dot-v1.0.0-b1-release.apk` (+ `.sha256`): Verified Ping-signed Android release APK (`app.lovable.pingbydot`, Version `1.0.0` / `v1.0.0-b1`, SHA-256 `26d2b9b9869f61802a24543576894503cfbafcfd1792df2334d3c717ff0aaa8b`).
- `corporate.css` & `corporate.js`: Responsive dark-emerald styling, mobile menu, and one-click SHA-256 copy helper.

## Official Product Destinations
- Ping Live Web Application: `https://www.justping.cv/app`
- Ping In-App Download Centre: `https://www.justping.cv/app/download`
- Privacy Policy: `https://www.justping.cv/app/privacy`
- Terms of Service: `https://www.justping.cv/app/terms`
- Support: `support@justping.cv`

## Connecting `https://justping.cv` (Apex Domain) to GitHub Pages

Currently, DNS routes **both** `justping.cv` (`A 216.198.79.1`) and `www.justping.cv` (`CNAME 0b5dfa6b53d34e18.vercel-dns-017.com`) to Vercel, which redirects `justping.cv` -> `www.justping.cv` -> `/app`.

To serve this marketing website directly at `https://justping.cv` while keeping the live Ping web app and Android App Links intact at `https://www.justping.cv/app`:

1. **Keep `www.justping.cv` on Vercel** (do not alter its CNAME; `/app`, `/app/*`, and `/.well-known/assetlinks.json` stay live on `www.justping.cv`).
2. **In Vercel Project Settings -> Domains:** Remove the apex redirect domain `justping.cv` (leaving `www.justping.cv` active).
3. **In your DNS provider for `justping.cv`:** Replace the apex `@` A record (`216.198.79.1`) with GitHub Pages apex A records:
   - `185.199.108.153`
   - `185.199.109.153`
   - `185.199.110.153`
   - `185.199.111.153`
4. **In GitHub Repository Settings -> Pages:** Set Custom Domain to `justping.cv` (which writes `CNAME` with `justping.cv` to `gh-pages`) and enable **Enforce HTTPS** once the TLS certificate provisions.
   *(Do not commit `CNAME` before DNS points to GitHub Pages, or `godson-create.github.io/pingbydot/downloads/*.apk` will redirect to Vercel and break APK downloads before DNS propagation.)*
