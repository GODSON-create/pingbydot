import { createFileRoute, Link, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppleButton, AuthDivider, AuthShell, GoogleButton } from "@/components/AuthShell";
import { PingMark } from "@/components/BrandLogo";
import { markIntentionalSignOut, useAuth } from "@/lib/auth";
import {
  authDestination,
  exchangePkceCodeOnce,
  extractAuthCallbackParams,
  formatAuthCallbackError,
  unwrapOnboardingDestination,
} from "@/lib/auth-return";
import {
  readRememberMePreference,
  writeRememberMePreference,
} from "@/lib/first-impression";
import { getSignupConfirmationRedirectUri } from "@/lib/native";
import { markWelcomeSeen, needsOnboarding } from "@/lib/pathways";
import { buildInternalNavigateOptions } from "@/lib/site";
import { trackEvent, trackSessionRestoredOnce } from "@/lib/telemetry";

export const Route = createFileRoute("/login")({
  staticData: { sitemap: false },
  validateSearch: (
    search: SearchSchemaInput & {
      next?: unknown;
      reason?: unknown;
      code?: unknown;
      token_hash?: unknown;
      type?: unknown;
      error?: unknown;
      error_description?: unknown;
      error_code?: unknown;
    },
  ) => ({
    ...(typeof search.next === "string" && search.next.trim()
      ? { next: authDestination(search.next) }
      : {}),
    ...(search.reason === "expired" ? { reason: "expired" as const } : {}),
    ...(typeof search.code === "string" ? { code: search.code } : {}),
    ...(typeof search.token_hash === "string" ? { token_hash: search.token_hash } : {}),
    ...(typeof search.type === "string" ? { type: search.type } : {}),
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(typeof search.error_description === "string"
      ? { error_description: search.error_description }
      : {}),
    ...(typeof search.error_code === "string" ? { error_code: search.error_code } : {}),
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Sign in — Ping" },
      { name: "description", content: "Sign in to Ping to connect, communicate, and discover." },
      { property: "og:title", content: "Sign in — Ping" },
      { property: "og:description", content: "Sign in to Ping." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const search = Route.useSearch() as {
    next?: string | undefined;
    reason?: "expired" | undefined;
    code?: string | undefined;
    token_hash?: string | undefined;
    type?: string | undefined;
    error?: string | undefined;
    error_description?: string | undefined;
    error_code?: string | undefined;
  };
  const next = search.next ?? "/";
  const {
    reason,
    code: routeCode,
    token_hash: routeTokenHash,
    type: routeType,
    error: routeError,
    error_description: routeErrorDesc,
    error_code: routeErrorCode,
  } = search;
  const {
    ready,
    user,
    profile,
    profileLoading,
    profileError,
    sessionExpired,
    clearSessionExpired,
    refreshProfile,
  } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [resendingConfirm, setResendingConfirm] = useState(false);
  const [callbackPending, setCallbackPending] = useState(false);
  const isExpiredNotice = reason === "expired" || sessionExpired;

  // Handle OAuth / email-confirmation callbacks (PKCE ?code=, OTP ?token_hash=, hash #access_token=, or errors)
  useEffect(() => {
    if (typeof window === "undefined") return;
    let active = true;
    const urlParams = extractAuthCallbackParams(window.location.search, window.location.hash);
    const code = urlParams.code ?? routeCode ?? null;
    const tokenHash = urlParams.tokenHash ?? routeTokenHash ?? null;
    const callbackType = urlParams.type ?? routeType ?? null;
    const accessToken = urlParams.accessToken;
    const refreshToken = urlParams.refreshToken;
    const oauthError = urlParams.error ?? routeErrorDesc ?? routeError ?? null;
    const oauthErrorCode = urlParams.errorCode ?? routeErrorCode ?? null;

    const cleanCallbackUrl = () => {
      const cleaned = new URLSearchParams(window.location.search);
      cleaned.delete("code");
      cleaned.delete("state");
      cleaned.delete("token_hash");
      cleaned.delete("type");
      cleaned.delete("error");
      cleaned.delete("error_description");
      cleaned.delete("error_code");
      const nextQs = cleaned.toString();
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${nextQs ? `?${nextQs}` : ""}`,
      );
    };

    if (oauthError) {
      trackEvent("auth_failed", { method: "oauth_callback" });
      setErr(formatAuthCallbackError(oauthError, oauthErrorCode));
      cleanCallbackUrl();
      return;
    }

    if (accessToken && refreshToken) {
      setCallbackPending(true);
      void supabase.auth
        .setSession({ access_token: accessToken, refresh_token: refreshToken })
        .then(({ error }) => {
          if (!active) return;
          cleanCallbackUrl();
          if (error) {
            trackEvent("auth_failed", { method: "oauth_callback" });
            setErr(formatAuthCallbackError(error.message));
          } else {
            clearSessionExpired();
          }
        })
        .finally(() => {
          if (active) setCallbackPending(false);
        });
      return () => {
        active = false;
      };
    }

    if (tokenHash && callbackType && typeof supabase.auth.verifyOtp === "function") {
      setCallbackPending(true);
      const otpType =
        callbackType === "signup" ||
        callbackType === "magiclink" ||
        callbackType === "email" ||
        callbackType === "invite" ||
        callbackType === "email_change"
          ? callbackType
          : "email";
      void supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: otpType })
        .then(({ error }) => {
          if (!active) return;
          cleanCallbackUrl();
          if (error) {
            trackEvent("auth_failed", { method: "email_callback" });
            setErr(formatAuthCallbackError(error.message));
          } else {
            clearSessionExpired();
          }
        })
        .catch((callbackErr) => {
          if (!active) return;
          cleanCallbackUrl();
          trackEvent("auth_failed", { method: "email_callback" });
          setErr(formatAuthCallbackError(callbackErr));
        })
        .finally(() => {
          if (active) setCallbackPending(false);
        });
      return () => {
        active = false;
      };
    }

    if (code) {
      setCallbackPending(true);
      void (async () => {
        try {
          const { data: sessionData } = await supabase.auth.getSession();
          if (!sessionData.session) {
            const { error } = await exchangePkceCodeOnce(code, (authCode) =>
              supabase.auth.exchangeCodeForSession(authCode),
            );
            if (!active) return;
            if (error) {
              const { data: retrySession } = await supabase.auth.getSession();
              if (!retrySession.session) {
                cleanCallbackUrl();
                trackEvent("auth_failed", { method: "oauth_callback" });
                setErr(formatAuthCallbackError(error.message));
                return;
              }
            }
          }
          if (active) {
            clearSessionExpired();
            cleanCallbackUrl();
          }
        } catch (callbackErr) {
          if (!active) return;
          cleanCallbackUrl();
          trackEvent("auth_failed", { method: "oauth_callback" });
          setErr(formatAuthCallbackError(callbackErr));
        } finally {
          if (active) setCallbackPending(false);
        }
      })();
    }

    return () => {
      active = false;
    };
  }, [routeCode, routeTokenHash, routeType, routeError, routeErrorDesc, routeErrorCode, clearSessionExpired]);

  useEffect(() => {
    if (!ready || !user || profileLoading || profileError || callbackPending) return;
    markWelcomeSeen();
    const isNew = needsOnboarding(profile);
    const resolvedNext = unwrapOnboardingDestination(next);
    trackSessionRestoredOnce(isNew);
    if (isNew) {
      navigate({ to: "/onboarding", search: { next: resolvedNext }, replace: true });
    } else {
      navigate(buildInternalNavigateOptions(resolvedNext, { replace: true }) as any);
    }
  }, [ready, user, profile, profileLoading, profileError, callbackPending, next, navigate]);

  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState<boolean>(() => readRememberMePreference());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setNeedsEmailConfirm(false);
    writeRememberMePreference(rememberMe);
    setPending(true);
    trackEvent("auth_started", { method: "email" });
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        trackEvent("auth_failed", { method: "email" });
        const lowerMsg = (error.message || "").toLowerCase();
        if (lowerMsg.includes("confirm")) {
          setNeedsEmailConfirm(true);
          return setErr(
            "Please verify your email first — check your inbox (and spam folder), or resend the confirmation email below.",
          );
        }
        if (lowerMsg.includes("rate limit") || lowerMsg.includes("too many")) {
          return setErr("Too many sign-in attempts. Please wait a moment and try again.");
        }
        return setErr(
          "Couldn't log in. Check your email and password, or reset your password if needed.",
        );
      }
      markWelcomeSeen();
      clearSessionExpired();
      trackEvent("auth_completed", { method: "email", is_new_user: false });
    } catch {
      trackEvent("auth_failed", { method: "email" });
      setErr("Couldn't connect. Please try again.");
    } finally {
      setPending(false);
    }
  };

  const resendConfirmation = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail || resendingConfirm) return;
    setResendingConfirm(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: cleanEmail,
        options: { emailRedirectTo: getSignupConfirmationRedirectUri(next) },
      });
      if (error) {
        toast.error(error.message || "Couldn't resend confirmation email.");
      } else {
        toast.success(`Confirmation link resent to ${cleanEmail}`);
      }
    } catch {
      toast.error("Couldn't connect to resend confirmation email.");
    } finally {
      setResendingConfirm(false);
    }
  };

  if (ready && user && profileError) {
    return (
      <AuthShell
        title="Signed in, finishing setup"
        subtitle="We authenticated your account, but couldn't load your Ping profile yet."
        showWelcomeLink={false}
      >
        <div className="space-y-4">
          <p
            role="alert"
            className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {profileError}
          </p>
          <Button type="button" variant="hero" className="w-full" onClick={() => refreshProfile()}>
            Retry loading profile
          </Button>
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => {
              markIntentionalSignOut();
              void supabase.auth.signOut({ scope: "local" }).catch(() => {});
            }}
          >
            Sign out
          </Button>
        </div>
      </AuthShell>
    );
  }

  if (!ready || user) {
    return (
      <div className="bg-hero flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 pb-24">
        <div
          role="status"
          aria-live="polite"
          className="surface-card flex flex-col items-center gap-3 rounded-3xl px-8 py-7 text-center shadow-lift"
        >
          <PingMark variant="lime" size="lg" alt="Ping by DOT" />
          <p className="text-sm font-medium text-muted-foreground">
            {user ? "Opening Ping…" : "Restoring your session…"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <AuthShell
      mode="login"
      title="Welcome back!"
      subtitle="Sign in to continue"
      footer={
        <>
          Don&apos;t have an account?{" "}
          <Link
            to="/signup"
            search={{ next }}
            className="font-semibold text-[#138A4B] hover:underline underline-offset-4 dark:text-[#C7F36B] christmas:text-[#8A1826]"
          >
            Sign up
          </Link>
        </>
      }
    >
      {isExpiredNotice && !err ? (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-gold/40 bg-gold/10 px-4 py-3 text-xs font-medium text-foreground"
        >
          Your session expired. Sign in again to continue.
        </div>
      ) : null}
      {callbackPending ? (
        <div
          role="status"
          className="mb-4 rounded-2xl border border-primary/25 bg-primary/10 px-4 py-3 text-center text-xs font-medium text-foreground"
        >
          Completing sign-in…
        </div>
      ) : null}

      <form onSubmit={submit} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email" className="text-xs font-semibold text-foreground/80">
            Email address
          </Label>
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="Email address"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-12 rounded-2xl border-border/80 bg-secondary/35 pl-11 pr-4 text-sm focus-visible:bg-background"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password" className="text-xs font-semibold text-foreground/80">
            Password
          </Label>
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="h-12 rounded-2xl border-border/80 bg-secondary/35 pl-11 pr-12 text-sm focus-visible:bg-background"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide characters" : "Reveal characters"}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5 text-xs">
          <label className="inline-flex cursor-pointer items-center gap-2 text-muted-foreground select-none">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => {
                setRememberMe(e.target.checked);
                writeRememberMePreference(e.target.checked);
              }}
              className="size-4 rounded border-border accent-[#138A4B] christmas:accent-[#8A1826]"
            />
            <span>Remember me</span>
          </label>
          <Link
            to="/forgot-password"
            className="font-semibold text-[#138A4B] hover:underline underline-offset-4 dark:text-[#C7F36B] christmas:text-[#8A1826]"
          >
            Forgot password?
          </Link>
        </div>

        {err && (
          <div
            role="alert"
            className="space-y-2 rounded-2xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
          >
            <p>{err}</p>
            {needsEmailConfirm && email.trim() ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={resendingConfirm}
                onClick={() => void resendConfirmation()}
                className="h-8 w-full rounded-full text-xs"
              >
                {resendingConfirm ? "Resending…" : "Resend confirmation email"}
              </Button>
            ) : null}
          </div>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={pending || callbackPending}
          className="h-12 w-full rounded-full bg-[#101B17] text-sm font-semibold text-white shadow-[0_12px_26px_-10px_rgba(16,27,23,0.55)] transition-all hover:bg-[#173C32] active:scale-[0.99] dark:bg-[#C7F36B] dark:text-[#0B221A] dark:hover:bg-[#d5f787] christmas:bg-[#7C1320] christmas:text-white christmas:shadow-[0_14px_28px_-10px_rgba(107,14,26,0.52)] christmas:hover:bg-[#5E0D17]"
        >
          {pending ? "Signing in…" : "Sign in"}
        </Button>
      </form>

      <AuthDivider label="or continue with" />

      <div className="space-y-2.5">
        <GoogleButton label="Continue with Google" variant="outline" next={next} onError={setErr} />
        <AppleButton label="Continue with Apple" next={next} onError={setErr} />
      </div>
    </AuthShell>
  );
}
