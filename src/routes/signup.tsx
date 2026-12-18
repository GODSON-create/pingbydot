import { createFileRoute, Link, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AtSign, Eye, EyeOff, Lock, Mail, MailCheck, User as UserIcon } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AppleButton, AuthDivider, AuthShell, GoogleButton } from "@/components/AuthShell";
import { PingMark } from "@/components/BrandLogo";
import { markIntentionalSignOut, useAuth } from "@/lib/auth";
import { authDestination, unwrapOnboardingDestination } from "@/lib/auth-return";
import { getSignupConfirmationRedirectUri } from "@/lib/native";
import { markWelcomeSeen, needsOnboarding } from "@/lib/pathways";
import { buildInternalNavigateOptions } from "@/lib/site";
import { trackEvent, trackSessionRestoredOnce } from "@/lib/telemetry";
import { usernameSchema } from "@/lib/validation";

export const Route = createFileRoute("/signup")({
  staticData: { sitemap: false },
  validateSearch: (search: SearchSchemaInput & { next?: unknown }) => ({
    ...(typeof search.next === "string" && search.next.trim()
      ? { next: authDestination(search.next) }
      : {}),
  }),
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, nofollow" },
      { title: "Sign up — Ping" },
      {
        name: "description",
        content: "Create your Ping account to connect, communicate, discover, and share.",
      },
      { property: "og:title", content: "Sign up — Ping" },
      {
        property: "og:description",
        content: "Join Ping by DOT — open to everyone.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Signup,
});

function Signup() {
  const navigate = useNavigate();
  const { next: rawNext } = Route.useSearch();
  const next = rawNext ?? "/";
  const { ready, user, profile, profileLoading, profileError, refreshProfile } = useAuth();
  const [f, setF] = useState({ name: "", username: "", email: "", password: "" });
  const [showPassword, setShowPassword] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [sent, setSent] = useState(false);
  const [resending, setResending] = useState(false);

  // Restore existing authenticated sessions straight into Ping (or onboarding if new)
  useEffect(() => {
    if (!ready || !user || profileLoading || profileError) return;
    markWelcomeSeen();
    const isNew = needsOnboarding(profile);
    const resolvedNext = unwrapOnboardingDestination(next);
    trackSessionRestoredOnce(isNew);
    if (isNew) {
      navigate({ to: "/onboarding", search: { next: resolvedNext }, replace: true });
    } else {
      navigate(buildInternalNavigateOptions(resolvedNext, { replace: true }) as any);
    }
  }, [ready, user, profile, profileLoading, profileError, next, navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    const u = usernameSchema.safeParse(f.username);
    if (!f.name.trim()) return setErr("Add your name.");
    if (!u.success)
      return setErr("Username: " + (u.error.issues[0]?.message || "Choose a valid username."));
    if (f.password.length < 8) return setErr("Use at least 8 characters for your password.");
    setPending(true);
    trackEvent("auth_started", { method: "email" });
    try {
      const { data: taken, error: lookupError } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", u.data)
        .maybeSingle();
      if (lookupError) {
        trackEvent("auth_failed", { method: "email" });
        return setErr("Couldn't check that username. Try again.");
      }
      if (taken) {
        return setErr("That username is taken. Try another.");
      }
      const { data, error } = await supabase.auth.signUp({
        email: f.email.trim(),
        password: f.password,
        options: {
          emailRedirectTo: getSignupConfirmationRedirectUri(next),
          data: { username: u.data, display_name: f.name.trim() },
        },
      });
      if (error) {
        trackEvent("auth_failed", { method: "email" });
        return setErr(
          /already registered/i.test(error.message)
            ? "An account with this email already exists. Try signing in with Google or logging in."
            : error.message,
        );
      }
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        trackEvent("auth_failed", { method: "email" });
        return setErr(
          "An account with this email already exists. Try signing in with Google or logging in.",
        );
      }
      markWelcomeSeen();
      trackEvent("auth_completed", { method: "email", is_new_user: true });
      if (data.session) {
        const resolvedNext = unwrapOnboardingDestination(next);
        navigate({ to: "/onboarding", search: { next: resolvedNext }, replace: true });
        return;
      }
      setSent(true);
    } catch {
      trackEvent("auth_failed", { method: "email" });
      setErr("Couldn't connect. Please try again.");
    } finally {
      setPending(false);
    }
  };

  if (ready && user && profileError) {
    return (
      <AuthShell
        title="Account ready, finishing setup"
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
            {user ? "Opening Ping…" : "Checking your session…"}
          </p>
        </div>
      </div>
    );
  }

  if (sent)
    return (
      <AuthShell
        mode="signup"
        title="Check your inbox"
        subtitle={`We sent a confirmation link to ${f.email}.`}
        showWelcomeLink={false}
      >
        <div className="flex flex-col items-center text-center">
          <div className="flex size-16 items-center justify-center rounded-full bg-lime text-lime-foreground animate-float-a">
            <MailCheck className="size-7" />
          </div>
          <p className="mt-5 text-sm text-muted-foreground">
            Click the link to verify your email, then continue straight into Ping. Can&apos;t find it?
            Check spam.
          </p>
          <div className="mt-6 flex w-full flex-col gap-2.5">
            <Button
              type="button"
              disabled={resending}
              className="h-12 w-full rounded-full bg-[#101B17] text-white hover:bg-[#173C32] dark:bg-[#C7F36B] dark:text-[#0B221A] christmas:bg-[#7C1320] christmas:text-white christmas:hover:bg-[#5E0D17]"
              onClick={async () => {
                const cleanEmail = f.email.trim();
                if (!cleanEmail || resending) return;
                setResending(true);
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
                  setResending(false);
                }
              }}
            >
              {resending ? "Resending…" : "Resend confirmation email"}
            </Button>
            <Button asChild variant="outline" className="h-12 w-full rounded-full">
              <Link to="/login">Back to sign in</Link>
            </Button>
          </div>
        </div>
      </AuthShell>
    );

  return (
    <AuthShell
      mode="signup"
      title="Create your account"
      subtitle="Join communities and connect with your people"
      footer={
        <>
          Already have an account?{" "}
          <Link
            to="/login"
            search={{ next }}
            className="font-semibold text-[#138A4B] hover:underline underline-offset-4 dark:text-[#C7F36B] christmas:text-[#8A1826]"
          >
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-3.5">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="name" className="text-xs font-semibold text-foreground/80">
              Your name
            </Label>
            <div className="relative">
              <UserIcon
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="name"
                autoComplete="name"
                placeholder="Ada Okafor"
                value={f.name}
                onChange={(e) => setF({ ...f, name: e.target.value })}
                className="h-11 rounded-2xl border-border/80 bg-secondary/35 pl-10 pr-3 text-sm focus-visible:bg-background"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="username" className="text-xs font-semibold text-foreground/80">
              Username
            </Label>
            <div className="relative">
              <AtSign
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                id="username"
                autoComplete="username"
                placeholder="ada_okafor"
                value={f.username}
                onChange={(e) => setF({ ...f, username: e.target.value.toLowerCase() })}
                className="h-11 rounded-2xl border-border/80 bg-secondary/35 pl-10 pr-3 text-sm focus-visible:bg-background"
              />
            </div>
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="email" className="text-xs font-semibold text-foreground/80">
            Email address
          </Label>
          <div className="relative">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="Email address"
              required
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              className="h-11 rounded-2xl border-border/80 bg-secondary/35 pl-10 pr-3 text-sm focus-visible:bg-background"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label htmlFor="password" className="text-xs font-semibold text-foreground/80">
            Password
          </Label>
          <div className="relative">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              required
              value={f.password}
              onChange={(e) => setF({ ...f, password: e.target.value })}
              className="h-11 rounded-2xl border-border/80 bg-secondary/35 pl-10 pr-12 text-sm focus-visible:bg-background"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide characters" : "Reveal characters"}
              aria-pressed={showPassword}
              className="absolute right-2 top-1/2 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </div>

        {err && (
          <p
            role="alert"
            className="rounded-2xl border border-destructive/25 bg-destructive/10 px-3.5 py-2.5 text-xs leading-relaxed text-destructive"
          >
            {err}
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          disabled={pending}
          className="h-12 w-full rounded-full bg-[#101B17] text-sm font-semibold text-white shadow-[0_12px_26px_-10px_rgba(16,27,23,0.55)] transition-all hover:bg-[#173C32] active:scale-[0.99] dark:bg-[#C7F36B] dark:text-[#0B221A] dark:hover:bg-[#d5f787] christmas:bg-[#7C1320] christmas:text-white christmas:shadow-[0_14px_28px_-10px_rgba(107,14,26,0.52)] christmas:hover:bg-[#5E0D17]"
        >
          {pending ? "Creating account…" : "Create account"}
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
