import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { isFirebaseGoogleAuthConfigured, signInWithGooglePopup } from "@/lib/firebase";
import { formatGoogleAuthError } from "@/lib/google-oauth-helpers";
import { getAuthRedirectUri, isNative, openNativeAuthBrowser } from "@/lib/native";
import { trackEvent } from "@/lib/telemetry";
import { Button } from "@/components/ui/button";
import { PingMark } from "@/components/BrandLogo";

export function AuthShell({
  title,
  subtitle,
  children,
  sticker,
  showWelcomeLink = true,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  sticker?: string;
  showWelcomeLink?: boolean;
}) {
  return (
    <div className="bg-hero relative overflow-hidden px-4 py-7 pb-24 sm:px-5 sm:py-16">
      <div className="surface-card relative mx-auto max-w-md rounded-[2rem] p-6 sm:p-9">
        {sticker && (
          <span className="sticker absolute -top-3 right-6 rotate-3 bg-lime text-lime-foreground">
            {sticker}
          </span>
        )}
        <div className="mb-5 flex items-center gap-3">
          <PingMark variant="lime" size="lg" alt="PING Official Lime Mark" />
          <div>
            <span className="font-display text-lg font-extrabold tracking-tight text-foreground">
              Ping
            </span>
            <span className="ml-1.5 text-[10px] font-bold uppercase tracking-widest text-primary">
              BY DOT
            </span>
            <p className="text-xs text-muted-foreground">
              Social · Communication · Discovery · Economy
            </p>
          </div>
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
        <div className="mt-7">{children}</div>
        <p className="mt-5 text-center text-[11px] leading-relaxed text-muted-foreground">
          By continuing, you agree to Ping&apos;s{" "}
          <Link to="/terms" className="underline hover:text-foreground">
            Terms of Service
          </Link>{" "}
          and{" "}
          <Link to="/privacy" className="underline hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </p>
        {showWelcomeLink && (
          <div className="mt-4 border-t border-border/50 pt-4 text-center">
            <Link
              to="/welcome"
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              See the 3-slide Ping welcome tour &rarr;
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

export function GoogleButton({
  label,
  next = "/",
  variant = "hero",
}: {
  label: string;
  next?: string;
  variant?: "hero" | "outline";
}) {
  const [pending, setPending] = useState(false);

  const launchExternalOrBrowser = (url: string) => {
    void openNativeAuthBrowser(url);
  };

  return (
    <Button
      type="button"
      variant={variant}
      size="lg"
      disabled={pending}
      className="w-full"
      onClick={async () => {
        if (pending) return;
        setPending(true);
        trackEvent("auth_started", { method: "google" });

        const redirectUri = getAuthRedirectUri(next);
        const isLovableHost = /(?:^|\.)lovable\.(?:app|dev)$|(?:^|\.)lovableproject\.com$/i.test(
          window.location.hostname,
        );
        let isInIframe = false;
        try {
          isInIframe = window.self !== window.top;
        } catch {
          isInIframe = true;
        }

        try {
          // 1. On Lovable-hosted domains, prefer the Lovable OAuth broker when active.
          let canUseLovableBroker = !isNative && isInIframe && isLovableHost;
          if (!isNative && !isInIframe && isLovableHost) {
            try {
              const probe = await fetch(
                `/~oauth/initiate?provider=google&redirect_uri=${encodeURIComponent(redirectUri)}`,
                { method: "GET", redirect: "manual" },
              );
              canUseLovableBroker =
                probe.type === "opaqueredirect" || (probe.status >= 300 && probe.status < 400);
            } catch {
              canUseLovableBroker = false;
            }
          }

          if (canUseLovableBroker) {
            const r = await lovable.auth.signInWithOAuth("google", {
              redirect_uri: redirectUri,
            });
            if (r.error) {
              trackEvent("auth_failed", { method: "google" });
              toast.error(
                r.error.message || "Google sign-in didn't work. Try email & password instead.",
              );
              setPending(false);
            }
            return;
          }

          // 2. Primary web & iframe-safe Google OAuth via Firebase popup authentication.
          if (!isNative && isFirebaseGoogleAuthConfigured()) {
            try {
              const result = await signInWithGooglePopup();

              // Best-effort bridge to Supabase Auth when Google OIDC ID tokens are enabled.
              if (result.idToken && typeof supabase.auth.signInWithIdToken === "function") {
                try {
                  await supabase.auth.signInWithIdToken({
                    provider: "google",
                    token: result.idToken,
                  });
                } catch {
                  // Continue seamlessly with the verified Firebase Google session.
                }
              }

              trackEvent("auth_completed", { method: "google", is_new_user: false });
              const displayName =
                result.firebaseUser.displayName ||
                result.firebaseUser.email ||
                "your Google account";
              toast.success(`Signed in with Google as ${displayName}`);
              setPending(false);
              return;
            } catch (fbErr) {
              const formatted = formatGoogleAuthError(fbErr);
              if (formatted.isCancelled) {
                setPending(false);
                return;
              }
              trackEvent("auth_failed", { method: "google" });
              toast.error(formatted.message);
              setPending(false);
              return;
            }
          }

          // 3. Native Capacitor / fallback Supabase OAuth flow.
          const { data, error } = await supabase.auth.signInWithOAuth({
            provider: "google",
            options: {
              redirectTo: redirectUri,
              skipBrowserRedirect: true,
            },
          });

          if (error) {
            trackEvent("auth_failed", { method: "google" });
            const msg = error.message || "";
            if (/missing oauth secret|unsupported provider/i.test(msg)) {
              toast.error(
                "Google OAuth credentials are not configured on Supabase Auth yet. Enable Google provider secrets in Supabase or use email & password.",
              );
            } else {
              toast.error(msg || "Google sign-in didn't work. Try again.");
            }
            setPending(false);
            return;
          }

          if (data?.url) {
            try {
              const authProbe = await fetch(data.url, {
                method: "GET",
                redirect: "manual",
              });
              if (
                authProbe.type === "opaqueredirect" ||
                (authProbe.status >= 300 && authProbe.status < 400)
              ) {
                launchExternalOrBrowser(data.url);
                if (isNative) setPending(false);
                return;
              }
              if (authProbe.status >= 400) {
                trackEvent("auth_failed", { method: "google" });
                let serverMsg = "";
                try {
                  const payload = (await authProbe.json()) as {
                    msg?: string;
                    error_description?: string;
                    message?: string;
                  };
                  serverMsg = payload.msg || payload.error_description || payload.message || "";
                } catch {
                  serverMsg = "";
                }
                if (/missing oauth secret|unsupported provider/i.test(serverMsg)) {
                  toast.error(
                    "Google OAuth credentials are not configured on Supabase Auth yet. Enable Google provider secrets in Supabase or use email & password.",
                  );
                } else {
                  toast.error(
                    serverMsg || "Google sign-in is unavailable right now. Try email & password.",
                  );
                }
                setPending(false);
                return;
              }
            } catch {
              if (typeof navigator !== "undefined" && !navigator.onLine) {
                trackEvent("auth_failed", { method: "google" });
                toast.error("You appear to be offline. Reconnect and try again.");
                setPending(false);
                return;
              }
              launchExternalOrBrowser(data.url);
              if (isNative) setPending(false);
              return;
            }
          }

          trackEvent("auth_failed", { method: "google" });
          toast.error("Could not start Google sign-in. Try email & password instead.");
          setPending(false);
        } catch {
          trackEvent("auth_failed", { method: "google" });
          toast.error("Couldn't connect to Google sign-in. Try again.");
          setPending(false);
        }
      }}
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4 shrink-0">
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        />
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.86-3c-.98.66-2.23 1.06-3.42 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
      </svg>
      {pending ? "Connecting to Google…" : label}
    </Button>
  );
}

export function OrDivider() {
  return (
    <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
      <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
    </div>
  );
}
