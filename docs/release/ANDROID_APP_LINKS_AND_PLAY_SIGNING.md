# Android App Links & Google Play App Signing Guide

This document describes the canonical Android App Links configuration for **Ping by DOT** (`app.lovable.pingbydot`) and how to append Google's Play App Signing certificate fingerprint after the first Play Console upload.

## Canonical Configuration

- **Android package (`applicationId`)**: `app.lovable.pingbydot`
- **Verified HTTPS App Links host**: `www.justping.cv` (only)
- **App Link paths**: `/app` (exact) and `/app/` (prefix)
- **Asset Links statement URL**: `https://www.justping.cv/.well-known/assetlinks.json` (must return HTTP `200` directly with `application/json` and zero redirects)
- **Custom OAuth callback URL scheme**: `pingbydot://` (`@string/custom_url_scheme` in `android/app/src/main/res/values/strings.xml`)
- **Excluded hosts from `autoVerify`**:
  - `justping.cv` (currently returns HTTP `308` redirect on `/.well-known/assetlinks.json`, which fails Android's no-redirect domain verification requirement)
  - `pingbydot.lovable.app` (returns HTTP `404` on `/.well-known/assetlinks.json`)

## Current Verified Upload Signing Certificate Fingerprint

`public/.well-known/assetlinks.json` currently authorizes the verified upload/release signing certificate:

```
30:0E:9C:6A:38:F6:A8:83:B0:95:71:A5:2F:5E:D3:65:F3:50:AB:55:68:B6:AA:14:B7:7B:84:5F:E8:19:B5:E5
```

**Do NOT remove this fingerprint.** It verifies direct-install signed APKs (e.g. `v1.0.0-b1` internal QA / website installs) as well as locally signed release builds.

## Where to Add Google's Play App Signing Certificate Fingerprint

After uploading the first signed `.aab` to Google Play Console (Internal Testing / Closed Testing / Production):

1. Open **Google Play Console** → select **Ping by DOT** (`app.lovable.pingbydot`).
2. Go to **Test and release** → **Setup** → **App signing** (or **App integrity** → **App signing**).
3. Copy the **SHA-256 certificate fingerprint** under **App signing key certificate** (uppercase hex pairs separated by colons).
4. **Append** it as a second entry in `sha256_cert_fingerprints` inside [`public/.well-known/assetlinks.json`](../../public/.well-known/assetlinks.json) — keeping the existing upload certificate fingerprint intact:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "app.lovable.pingbydot",
      "sha256_cert_fingerprints": [
        "30:0E:9C:6A:38:F6:A8:83:B0:95:71:A5:2F:5E:D3:65:F3:50:AB:55:68:B6:AA:14:B7:7B:84:5F:E8:19:B5:E5",
        "PASTE_GOOGLE_PLAY_APP_SIGNING_SHA256_HERE"
      ]
    }
  }
]
```

5. Deploy `main` so `https://www.justping.cv/.well-known/assetlinks.json` serves both fingerprints directly with HTTP `200`.

## How to Verify Android App Links on a Real Device (Android 12+ / API 31+)

Never mark App Links as verified until Android's own domain verification agent confirms `verified` on a real device/emulator running the updated manifest:

```bash
# 1. Re-run domain verification on a connected Android device
adb shell pm set-app-links --package app.lovable.pingbydot 0 all
adb shell pm verify-app-links --re-verify app.lovable.pingbydot

# 2. Wait ~10-20 seconds, then inspect verification state
adb shell pm get-app-links app.lovable.pingbydot
```

Expected output when verified:

```text
  app.lovable.pingbydot:
    ID: ...
    Signatures: [30:0E:9C:6A:...]
    Domain verification state:
      www.justping.cv: verified
```

```bash
# 3. Smoke-test opening a /app deep link directly in Ping
adb shell am start -W -a android.intent.action.VIEW -d "https://www.justping.cv/app/inbox?section=hubs"
```
