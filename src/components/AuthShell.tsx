import { useEffect, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { BrandLogo, PingMark } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import {
  DesktopAuthArtPanel,
  MobileAuthHeroVisual,
} from "@/components/first-impression/PingIllustrations";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { getAuthRedirectUri, isNative } from "@/lib/native";
import { isFirebaseGoogleAuthConfigured, signInWithGooglePopup } from "@/lib/firebase";
import {
  formatGoogleAuthError,
  isFirebaseWebPreviewAuthAllowed,
  isSupabaseMissingOAuthSecretError,
  resolveGoogleAuthStrategy,
} from "@/lib/google-oauth-helpers";
import { formatAppleAuthError } from "@/lib/first-impression";
import {
  parseSupabaseOAuthPreflight,
  resolveAppleOAuthStrategy,
} from "@/lib/product-refinement";
import { trackEvent } from "@/lib/telemetry";
import { cn } from "@/lib/utils";

const NATIVE_OAUTH_RETURN_STORAGE_KEY = "ping_native_oauth_next";
const OAUTH_REDIRECT_TIMEOUT_MS = 12_000;

export type AuthShellMode = "login" | "signup" | "recovery";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  showWelcomeLink = true,
  mode = "login",
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  showWelcomeLink?: boolean;
  mode?: AuthShellMode;
}) {
  return (
    <div className="min-h-dvh w-full bg-[#E5F6EC] text-foreground dark:bg-[#0C261E] christmas:bg-[#660C17] lg:flex lg:items-center lg:justify-center lg:bg-[#EEF3F0] lg:dark:bg-[#060D0A] lg:christmas:bg-[#F4E8E4] lg:p-6 xl:p-10">
      {/* Desktop: Spacious 50/50 Split-Screen Container | Mobile: Full-bleed Hero + Curved Sheet */}
      <div className="flex min-h-dvh w-full flex-col lg:min-h-[680px] lg:max-w-[1060px] lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-2 lg:overflow-hidden lg:rounded-[36px] lg:border lg:border-border/70 lg:bg-white lg:dark:bg-[#0D1713] lg:christmas:bg-[#FFFFFF] lg:christmas:border-[#E7D5D0] lg:p-4 lg:shadow-[0_32px_90px_-34px_rgba(11,40,30,0.28)] lg:christmas:shadow-[0_32px_90px_-34px_rgba(107,14,26,0.34)]">
        {/* LEFT PANEL — Desktop immersive Ping brand visual */}
        <div className="hidden lg:block">
          <DesktopAuthArtPanel mode={mode} />
        </div>

        {/* TOP HERO — Mobile friendly illustrated Ping characters */}
        <div className="relative lg:hidden">
          <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(0.875rem,env(safe-area-inset-top))]">
            <Link
              to="/explore"
              className="pointer-events-auto inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#10241D] shadow-sm backdrop-blur-md transition-colors hover:bg-white dark:bg-[#0D211A]/85 dark:text-white christmas:border christmas:border-white/20 christmas:bg-[#49070F]/75 christmas:text-[#FFF8F2] christmas:hover:bg-[#5E0A15]"
              aria-label="Back to Explore"
            >
              <ArrowLeft className="size-3.5" />
              <span>Explore</span>
            </Link>
            <div className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full bg-white/85 px-2.5 py-1 shadow-sm backdrop-blur-md dark:bg-[#0D211A]/85 christmas:border christmas:border-white/20 christmas:bg-[#49070F]/75">
              <PingMark variant="lime" size="xs" alt="Ping" className="shadow-none" />
              <span className="font-display text-xs font-extrabold tracking-tight text-[#10241D] dark:text-white christmas:text-[#FFF8F2]">
                Ping
              </span>
            </div>
          </div>
          <MobileAuthHeroVisual mode={mode} />
        </div>

        {/* RIGHT PANEL (Desktop) / CURVED FORM SHEET (Mobile) */}
        <div className="relative z-10 -mt-7 flex flex-1 flex-col justify-between rounded-t-[32px] bg-white px-6 pt-7 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-[0_-14px_40px_-16px_rgba(10,36,27,0.16)] dark:bg-[#0B1411] christmas:bg-[#FFFFFF] christmas:shadow-[0_-16px_44px_-16px_rgba(78,8,16,0.34)] sm:px-10 lg:mt-0 lg:rounded-none lg:bg-transparent lg:christmas:bg-transparent lg:px-8 lg:py-8 lg:shadow-none xl:px-12 xl:py-10">
          {/* Desktop top brand lockup */}
          <div className="hidden items-center justify-between lg:flex">
            <Link to="/explore" className="inline-flex items-center" aria-label="Ping by DOT">
              <BrandLogo />
            </Link>
            {showWelcomeLink && (
              <Link
                to="/welcome"
                className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                Product tour
              </Link>
            )}
          </div>

          {/* Form Body */}
          <div className="mx-auto w-full max-w-[400px] flex-1 flex flex-col justify-center lg:py-6">
            <div className="text-center">
              <h1 className="font-display text-[28px] sm:text-[32px] font-extrabold tracking-[-0.025em] text-foreground leading-[1.1]">
                {title}
              </h1>
              {subtitle && (
                <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{subtitle}</p>
              )}
            </div>

            <div className="mt-6">{children}</div>

            {footer && (
              <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
            )}
          </div>

          {/* Clean legal & onboarding footer */}
          <div className="mx-auto mt-6 w-full max-w-[400px] space-y-2 text-center">
            {showWelcomeLink && (
              <p className="text-xs text-muted-foreground lg:hidden">
                New to Ping?{" "}
                <Link
                  to="/welcome"
                  className="font-semibold text-foreground hover:underline underline-offset-4"
                >
                  See how Ping works
                </Link>
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-muted-foreground/85">
              By continuing, you agree to Ping&apos;s{" "}
              <Link to="/terms" className="underline hover:text-foreground">
                Terms
              </Link>{" "}
              and{" "}
              <Link to="/privacy" className="underline hover:text-foreground">
                Privacy Policy
              </Link>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AuthDivider({ label = "or continue with" }: { label?: string }) {
  return (
    <div className="relative my-5 flex items-center gap-3">
      <div className="h-px flex-1 bg-border/80" />
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <div className="h-px flex-1 bg-border/80" />
    </div>
  );
}

export function OrDivider({ label = "or continue with" }: { label?: string }) {
  return <AuthDivider label={label} />;
}

export function GoogleButton({
  next = "/",
  label = "Continue with Google",
  variant = "hero",
  onBeforeAuth,
  onError,
}: {
  next?: string;
  label?: string;
  variant?: "hero" | "outline";
  onBeforeAuth?: () => void;
  onError?: (message: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  useEffect(() => {
    const clearBusy = () => setBusy(false);
    window.addEventListener("pageshow", clearBusy);
    return () => window.removeEventListener("pageshow", clearBusy);
  }, []);

  const go = async () => {
    setBusy(true);
    setAuthError(null);
    onError?.(null);
    setFallbackUrl(null);
    onBeforeAuth?.();
    trackEvent("auth_started", { method: "google", next });

    const redirectTo = getAuthRedirectUri(next);

    const hostname = window.location.hostname;
    const isLovableHost =
      hostname.endsWith(".lovable.app") ||
      hostname.endsWith(".lovable.dev") ||
      hostname.endsWith(".lovableproject.com");
    const allowFirebasePreviewAuth = isFirebaseWebPreviewAuthAllowed(hostname);
    const strategy = resolveGoogleAuthStrategy({
      hostname,
      isNative,
      isFirebaseConfigured: isFirebaseGoogleAuthConfigured(),
      canUseLovableBroker: !isNative && isLovableHost,
      allowFirebasePreviewAuth,
    });

    const resetTimer = window.setTimeout(() => {
      setBusy(false);
    }, OAUTH_REDIRECT_TIMEOUT_MS);

    try {
      if (isNative) {
        try {
          window.sessionStorage.setItem(NATIVE_OAUTH_RETURN_STORAGE_KEY, next);
        } catch {
          // Ignore storage restrictions
        }
      }

      if (strategy === "lovable_broker") {
        const result = await lovable.auth.signInWithOAuth("google", {
          redirect_uri: redirectTo,
        });
        if (!result.error) {
          if (result.redirected) return;
          window.clearTimeout(resetTimer);
          setBusy(false);
          return;
        }
      }

      if (strategy === "firebase_popup") {
        try {
          const result = await signInWithGooglePopup();
          window.clearTimeout(resetTimer);
          setBusy(false);
          if (result.firebaseUser) {
            trackEvent("auth_completed", { method: "google", provider: "firebase" });
          }
          return;
        } catch (fbErr) {
          const formatted = formatGoogleAuthError(fbErr);
          window.clearTimeout(resetTimer);
          setBusy(false);
          if (formatted.isCancelled) {
            toast.error(formatted.message);
            return;
          }
          setAuthError(formatted.message);
          onError?.(formatted.message);
          toast.error(formatted.message);
          return;
        }
      }

      // Authoritative Supabase OAuth PKCE flow (production justping.cv, native Capacitor, standard web)
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: {
            prompt: "select_account",
            access_type: "offline",
          },
        },
      });
      if (error || !data?.url) {
        window.clearTimeout(resetTimer);
        const rawErr = error?.message || "Couldn't start Google sign-in. Please try again.";
        const friendlyErr = isSupabaseMissingOAuthSecretError(rawErr)
          ? "Google sign-in is not enabled on this environment yet. Try email & password instead."
          : rawErr;
        setAuthError(friendlyErr);
        onError?.(friendlyErr);
        toast.error(friendlyErr);
        setBusy(false);
        return;
      }

      setFallbackUrl(data.url);
      if (isNative) {
        try {
          const { Browser } = await import("@capacitor/browser");
          await Browser.open({ url: data.url, presentationStyle: "popover" });
          return;
        } catch {
          window.location.assign(data.url);
          return;
        }
      }

      if (window.top && window.top !== window) {
        try {
          window.top.location.href = data.url;
          return;
        } catch {
          window.location.assign(data.url);
          return;
        }
      }
      window.location.assign(data.url);
    } catch (e) {
      window.clearTimeout(resetTimer);
      const formatted = formatGoogleAuthError(e);
      setAuthError(formatted.message);
      onError?.(formatted.message);
      toast.error(formatted.message);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant={variant}
        size="lg"
        className={cn(
          "h-12 w-full rounded-full font-semibold text-sm transition-all",
          variant === "outline" &&
            "border-border/80 bg-secondary/45 text-foreground hover:bg-secondary/85 dark:bg-secondary/50",
        )}
        onClick={go}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="size-4 shrink-0"
            aria-hidden="true"
            focusable="false"
          >
            <path
              fill="#EA4335"
              d="M12 5.04c1.66 0 3.15.57 4.32 1.69l3.24-3.24C17.6 1.66 15.04.6 12 .6 7.31.6 3.26 3.29 1.29 7.21l3.77 2.93C5.95 7.45 8.73 5.04 12 5.04Z"
            />
            <path
              fill="#4285F4"
              d="M23.49 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.44a5.51 5.51 0 0 1-2.39 3.61l3.67 2.85c2.14-1.98 3.77-4.89 3.77-8.65Z"
            />
            <path
              fill="#FBBC05"
              d="M5.06 14.86A7.18 7.18 0 0 1 4.68 12c0-.99.17-1.95.38-2.86L1.29 6.21A11.97 11.97 0 0 0 0 12c0 1.94.46 3.77 1.29 5.39l3.77-2.53Z"
            />
            <path
              fill="#34A853"
              d="M12 23.4c3.24 0 5.96-1.07 7.95-2.91l-3.67-2.85c-1.07.72-2.45 1.15-4.28 1.15-3.27 0-6.05-2.21-7.04-5.18l-3.77 2.93C3.26 20.71 7.31 23.4 12 23.4Z"
            />
          </svg>
        )}
        <span>{busy ? "Connecting to Google…" : label}</span>
      </Button>

      {fallbackUrl && !busy && (
        <p className="text-center text-xs text-muted-foreground">
          Redirect didn&apos;t start?{" "}
          <a
            href={fallbackUrl}
            target="_top"
            rel="noopener noreferrer"
            className="font-semibold text-foreground underline"
          >
            Continue to Google
          </a>
        </p>
      )}

      {authError && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
        >
          {authError}
        </p>
      )}
    </div>
  );
}

export function AppleButton({
  next = "/",
  label = "Continue with Apple",
  onBeforeAuth,
  onError,
}: {
  next?: string;
  label?: string;
  onBeforeAuth?: () => void;
  onError?: (message: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    const clearBusy = () => setBusy(false);
    window.addEventListener("pageshow", clearBusy);
    return () => window.removeEventListener("pageshow", clearBusy);
  }, []);

  const go = async () => {
    setBusy(true);
    setAuthError(null);
    onError?.(null);
    onBeforeAuth?.();
    trackEvent("auth_started", { method: "apple", next });

    const redirectTo = getAuthRedirectUri(next);
    const strategy = resolveAppleOAuthStrategy({
      hostname: window.location.hostname,
      isNative,
    });

    const resetTimer = window.setTimeout(() => {
      setBusy(false);
    }, OAUTH_REDIRECT_TIMEOUT_MS);

    try {
      if (isNative) {
        try {
          window.sessionStorage.setItem(NATIVE_OAUTH_RETURN_STORAGE_KEY, next);
        } catch {
          // Ignore storage restrictions
        }
      }

      if (strategy === "lovable_broker") {
        const result = await lovable.auth.signInWithOAuth("apple", {
          redirect_uri: redirectTo,
        });
        if (!result.error) {
          if (result.redirected) return;
          window.clearTimeout(resetTimer);
          setBusy(false);
          return;
        }
      }

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "apple",
        options: {
          redirectTo,
          scopes: "name email",
          skipBrowserRedirect: true,
        },
      });

      if (error || !data?.url) {
        window.clearTimeout(resetTimer);
        const friendly = formatAppleAuthError(error ?? new Error("Apple provider unavailable"));
        setAuthError(friendly);
        onError?.(friendly);
        toast.error(friendly);
        setBusy(false);
        return;
      }

      // Preflight the authorize endpoint on web so a disabled provider never strands the user on raw 400 JSON
      if (!isNative && typeof fetch === "function") {
        try {
          const probe = await fetch(data.url, { redirect: "manual" });
          const bodyText = probe.type === "opaqueredirect" ? "" : await probe.text().catch(() => "");
          const check = parseSupabaseOAuthPreflight({
            status: probe.status,
            type: probe.type,
            bodyText,
          });
          if (!check.ready) {
            window.clearTimeout(resetTimer);
            const friendly = formatAppleAuthError(
              new Error(check.rawMessage || "Unsupported provider: provider is not enabled"),
            );
            setAuthError(friendly);
            onError?.(friendly);
            toast.error(friendly);
            setBusy(false);
            return;
          }
        } catch {
          // If network/CORS blocks preflight, continue with normal browser navigation
        }
      }

      if (isNative) {
        try {
          const { Browser } = await import("@capacitor/browser");
          await Browser.open({ url: data.url, presentationStyle: "popover" });
          return;
        } catch {
          window.location.assign(data.url);
          return;
        }
      }

      if (window.top && window.top !== window) {
        try {
          window.top.location.href = data.url;
          return;
        } catch {
          window.location.assign(data.url);
          return;
        }
      }
      window.location.assign(data.url);
    } catch (e) {
      window.clearTimeout(resetTimer);
      const friendly = formatAppleAuthError(e);
      setAuthError(friendly);
      onError?.(friendly);
      toast.error(friendly);
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="h-12 w-full rounded-full border-border/80 bg-secondary/45 font-semibold text-sm text-foreground transition-all hover:bg-secondary/85 dark:bg-secondary/50"
        onClick={go}
        disabled={busy}
      >
        {busy ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <svg
            viewBox="0 0 24 24"
            className="size-4 shrink-0 fill-current"
            aria-hidden="true"
            focusable="false"
          >
            <path d="M16.37 12.66c-.02-2.1 1.72-3.12 1.8-3.17-1-1.45-2.54-1.64-3.08-1.67-1.3-.14-2.55.77-3.22.77-.67 0-1.69-.75-2.79-.73-1.43.02-2.75.84-3.48 2.12-1.5 2.59-.38 6.42 1.07 8.52.71 1.03 1.56 2.18 2.68 2.14 1.08-.04 1.49-.69 2.79-.69 1.3 0 1.67.69 2.8.67 1.16-.02 1.89-1.04 2.59-2.08.82-1.2 1.16-2.36 1.18-2.42-.03-.01-2.32-.89-2.34-3.49ZM14.25 6.46c.59-.72.99-1.71.88-2.71-.85.04-1.89.57-2.5 1.28-.54.63-1.02 1.65-.89 2.62.95.07 1.92-.48 2.51-1.19Z" />
          </svg>
        )}
        <span>{busy ? "Connecting to Apple…" : label}</span>
      </Button>

      {authError && (
        <p
          role="alert"
          className="rounded-2xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
        >
          {authError}
        </p>
      )}
    </div>
  );
}
