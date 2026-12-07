# Ping by DOT — Physical Android Device Acceptance & QA Checklist

**Branch:** `release/ping-foundation-readiness`  
**Android Package ID:** `app.lovable.pingbydot` *(preserved intentionally for this testing cycle; migrate to owned reverse-DNS e.g. `cv.justping.app` BEFORE first Google Play submission)*  
**Build Variant:** Debug APK (for physical-device QA & sideload testing only — **NOT** for public or Play Store distribution)

---

## 1. Verified Build Artifact & Sideload Instructions

| Field | Verified Value |
|---|---|
| Local APK Path | `android/app/build/outputs/apk/debug/app-debug.apk` |
| Package ID (`applicationId`) | `app.lovable.pingbydot` |
| Version | `1.0.0-debug` (`versionCode: 1`) |
| `minSdk` / `targetSdk` / `compileSdk` | `24` / `36` / `36` |
| `android:allowBackup` | `false` *(verified in compiled binary manifest via `aapt2 dump xmltree`)* |
| `android:debuggable` | `true` *(debug QA build)* |
| APK Size | `17,218,881 bytes` (`16.42 MB`) |
| SHA-256 Checksum | `57267235d5428ce33dc5e58f338e976f082cadbaf56d6ce071f905a48fc92c31` |
| R8 Release APK Verification *(Unsigned — local keystore absent)* | `android/app/build/outputs/apk/release/app-release-unsigned.apk` (`7,162,690 bytes` / `6.83 MB`, SHA-256 `5f6bc36e98870d3cd21a3d7f19a2f7de7a062b2646c42637cca8c59e1e10d523`) |
| Google Play Release AAB Verification *(Unsigned — local keystore absent)* | `android/app/build/outputs/bundle/release/app-release.aab` (`8,119,387 bytes` / `7.74 MB`, SHA-256 `36c5e1192462e7af2d3211eaba325fbce1906083e08541713c5c9cabbc07c62b`) |
| Bundled Capacitor Plugins (`11`) | `@capacitor/app`, `@capacitor/browser`, `@capacitor/camera`, `@capacitor/haptics`, `@capacitor/keyboard`, `@capacitor/local-notifications`, `@capacitor/network`, `@capacitor/push-notifications`, `@capacitor/share`, `@capacitor/splash-screen`, `@capacitor/status-bar` |
| Bundled Tier Badge SVGs | `tier-standard-silver.svg`, `tier-builder-plus-green.svg`, `tier-builder-pro-gold.svg` |
| Physical Device Status During Build Session | **NOT INSTALLED / DEVICE-PENDING** (`adb devices -l` reported `0` attached devices) |

### Install via USB (`adb`)

```powershell
# 1. Enable USB Debugging on the Android phone and connect via USB
adb devices -l

# 2. Verify SHA-256 matches 57267235d5428ce33dc5e58f338e976f082cadbaf56d6ce071f905a48fc92c31
Get-FileHash android\app\build\outputs\apk\debug\app-debug.apk -Algorithm SHA256

# 3. Install (replace existing debug build if present)
adb install -r android\app\build\outputs\apk\debug\app-debug.apk

# 4. Launch MainActivity
adb shell am start -n app.lovable.pingbydot/.MainActivity

# 5. Stream Capacitor & crash logs while testing
adb logcat -s Capacitor AndroidRuntime Chromium
```

### Manual Sideload (No Computer)

1. Transfer `app-debug.apk` to the phone.
2. Tap the APK in Files and allow **Install unknown apps** for the file manager.
3. Confirm the package installs cleanly as **Ping by DOT** (`app.lovable.pingbydot`).

---

## 2. Automated Pre-Device Verification vs Device-Pending Scope

- **Verified in Automated Checks (before device QA):**
  - Clean Capacitor web bundle build (`npm run mobile:web`) and Android sync (`npx cap sync android`).
  - Clean Gradle debug assembly (`:app:assembleDebug`), binary manifest verification (`aapt2`), badge SVG bundling, and 11 Capacitor plugin registrations.
  - Unit/component tests for account-tier badges, `MediaGalleryLightbox`, reduced-motion haptics, `useLongPress` (`data-card-link`), `GestureLayer` edge-strip/container guards, voice-note recording lifecycle, and Clips navigation.
  - Real PostgreSQL 17 (PGlite) security, RLS, account deletion, and unified entitlement RPC tests (`0000`–`0050`).
- **Strictly Device-Pending (MUST be executed on a physical Android phone and recorded below):**
  - Every row in Section 3 below begins as **`[ ] UNTESTED (Device-Pending)`**. Do not mark any item Passed without running it on real Android hardware.

---

## 3. Physical Device Acceptance Matrix

### A. Launch, Auth, Session Persistence & Offline Survival

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| A1 | Cold launch from launcher icon | Boot splash displays cleanly without white flash; app opens to feed/auth with zero `AndroidRuntime` crash in `logcat`. | `[ ]` | |
| A2 | Email/password login + session persistence | Sign in, force-close app from Recents, reopen -> user remains signed in. | `[ ]` | |
| A3 | Google OAuth sign-in & callback | Opens Chrome Custom Tab, completes Google auth, returns cleanly to `app.lovable.pingbydot` via deep link with valid session. | `[ ]` | |
| A4 | Offline cold-open survival (`auth.tsx` fix) | Enable Airplane Mode, force-close app, reopen -> user stays logged into cached session (NOT logged out); reconnect -> data refreshes cleanly. | `[ ]` | |
| A5 | Safe areas & cutouts (portrait + landscape) | Top status bar, notch/punch-hole, and bottom gesture bar do not obscure header, BottomNav, Moment viewer controls, or chat composer. | `[ ]` | |

### B. Account-Tier Badges & Unified Native Entitlements

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| B1 | Standard (Silver), Builder Plus (Green), Builder Pro (Gold) badge rendering | Crisp vector SVG badges render consistently on Profile, Feed cards, Comments, Messages, Hubs, Signals, Clips, and Explore in both Light and Dark themes. | `[ ]` | |
| B2 | Admin-granted Builder Pro/Plus visibility on Native | Log into an account granted Builder Pro/Plus via admin (`subscription_entitlements`) -> Gold/Green badge and Pro/Plus tier persist on native Android (no fallback to Free/Standard). | `[ ]` | |
| B3 | Badge independence from Identity Verification | Account-tier badge renders distinctly from Identity Verification badge; upgrading tier never auto-grants Identity Verification. | `[ ]` | |

### C. Pings, Rich Detail (`/p/$id`) & Multi-Photo Lightbox

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| C1 | Create Ping (text + single photo + 2–5 photo carousel + video) | Media uploads cleanly via native picker; published Ping appears in feed and opens `/p/$id` with ALL photos/videos, headline, needs/offers, polls, music, and reactions intact. | `[ ]` | |
| C2 | Single-tap photo -> `MediaGalleryLightbox` | Tapping an image in Feed, `/p/$id`, `/media`, or Chat opens fullscreen lightbox showing the tapped photo (including photos 2–4+ in multi-photo posts). | `[ ]` | |
| C3 | Pinch-to-zoom, double-tap zoom, pan & swipe | 2-finger pinch smoothly zooms 1x–4x; double-tap toggles zoom; dragging pans when zoomed; horizontal swipe navigates between slides at 1x; Close/Reset/+/- buttons work with ≥40px hit targets. | `[ ]` | |
| C4 | Double-tap to like on Ping media | Double-tapping media triggers heart burst animation, haptic feedback (when enabled), and increments Like count without duplicating requests. | `[ ]` | |
| C5 | Long-press Ping card & Re-Ping feedback | Touch-and-hold on a Ping card body/overlay opens contextual action sheet with medium haptic; normal tap still navigates; scrolling >10px cancels hold; Re-Ping triggers visual feedback + haptic. | `[ ]` | |

### D. Moments & Clips (Vertical Video)

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| D1 | Moments viewer safe areas & gestures | Progress bars & Close button sit below status bar/notch; horizontal swipe advances/rewinds moments cleanly without double-firing tap zones; vertical swipe down dismisses; double-tap likes with heart burst. | `[ ]` | |
| D2 | Clips vertical snap scroll without PTR conflict | Swiping up/down snaps smoothly between Clips; swiping down at top of `/clips` does NOT hijack scrolling into `GestureLayer` Pull-to-Refresh. | `[ ]` | |
| D3 | Clips double-tap like, mute/unmute & retry | Double-tap video triggers heart burst + like; single tap toggles play/pause; mute button toggles audio; offline/broken video displays retry control. | `[ ]` | |

### E. Messaging (DMs & HubChat) & Voice Notes

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| E1 | Swipe-to-reply in DM and HubChat | Swiping a message horizontally reveals the reply arrow, triggers light haptic, and populates reply preview without triggering Android OS system back gesture or page swipe. | `[ ]` | |
| E2 | Long-press message actions (no Android double-menu) | Holding a message opens ONE clean action menu (NO overlapping native browser context menu + app modal); works in both DM and HubChat. | `[ ]` | |
| E3 | Voice note hold-to-record, slide-cancel, slide-lock & tap fallback | Holding mic >200ms starts recording; sliding left cancels with warning haptic; sliding up locks hands-free recording; single-tap recording + Stop/Discard/Preview/Send remains usable with ≥40px buttons. | `[ ]` | |
| E4 | Keyboard resize & send flow | Opening Android soft keyboard (`adjustResize`) keeps chat composer visible above keyboard with bottom safe-area clearance; no horizontal overflow. | `[ ]` | |
| E5 | Push notification DM deep link | Opening `/inbox?conversation=<id>` or `/inbox?conversationId=<id>` navigates directly to the matching DM conversation. | `[ ]` | |
| E6 | Floating Ping Chat launcher & sheet | Circular PingMark launcher appears on Explore, Clips, and Profile (hidden on Inbox/Hubs/Signals/keyboard), displays live unread count, opens full-screen safe-area chat sheet synced with Inbox, and returns cleanly on Close or Android Back. | `[ ]` | |
| E7 | Swipe navigation for Hubs & Signals | Swiping left on Explore/Profile (or from the safe right-edge strip on Clips) slides open the Hubs & Signals drawer without horizontal overflow; tab selection persists; Back button, rightward swipe, or Android hardware Back returns cleanly. | `[ ]` | |

### F. Navigation, Pull-to-Refresh, Notifications, Haptics & Account Controls

| ID | Test Case | Expected Result | Status | Notes / Device |
|---|---|---|---|---|
| F1 | OS Back gesture & hardware/nav bar back | Swiping from the outer 20px left/right screen edge invokes Android OS back cleanly (never hijacked by `GestureLayer`); WelcomeCarousel swipes stay inside the carousel. | `[ ]` | |
| F2 | Pull-to-refresh on Feed/Explore | Pulling down from top of feed shows refresh indicator with light/success haptic and refreshes active queries without jarring full-tree remount flash. | `[ ]` | |
| F3 | Notification swipe-to-delete | Swiping a notification triggers haptic via `fireHaptic("warning")` with smooth 60fps drag (no layout jitter). | `[ ]` | |
| F4 | Settings: Haptics toggle & Reduced Motion | Disabling Haptics in Settings silences all gesture haptics; enabling Reduced Motion (`data-reduced-motion="true"`) suppresses animations and haptics consistently across the app. | `[ ]` | |
| F5 | Account deletion *(disposable QA account ONLY)* | Settings -> Delete Account executes `POST /api/account/delete`, signs out user, clears session, and blocks re-login with deleted credentials. *(Requires migration `0050` applied on target backend.)* | `[ ]` | |

---

## 4. Device Sign-Off Record

- **Tester Name:** ___________________________
- **Device Model(s) & Screen Size(s):** ___________________________
- **Android OS Version(s):** ___________________________
- **Backend Environment Tested Against:** ___________________________ *(Staging / Dev — note whether migration `0050` is applied)*
- **Critical / Blocker Issues Found:** ___________________________
- **Sign-Off Decision:** `[ ] Ready for Next Stage` / `[ ] Blocked (see issues above)`
