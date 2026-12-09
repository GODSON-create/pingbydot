import { useEffect } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { User } from "lucide-react";
import { PingMark } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/lib/auth";
import { NOINDEX, pageHead } from "@/lib/site";

export const Route = createFileRoute("/profile")({
  staticData: { sitemap: false },
  head: () => {
    const head = pageHead({
      title: "Profile — Ping by DOT",
      description: "Open your Ping profile, Pings, Clips, Moments, and builder links.",
      path: "/profile",
    });
    return {
      ...head,
      meta: [NOINDEX, ...head.meta],
    };
  },
  component: ProfileEntryRoute,
});

function ProfileEntryRoute() {
  const navigate = useNavigate();
  const { ready, user, profile, profileLoading, profileError, refreshProfile } = useAuth();

  useEffect(() => {
    if (!ready || !user || profileLoading || profileError) return;
    if (profile?.username) {
      navigate({
        to: "/@{$username}",
        params: { username: profile.username },
        replace: true,
      });
    } else {
      navigate({
        to: "/onboarding",
        search: { next: "/profile" },
        replace: true,
      });
    }
  }, [ready, user, profile, profileLoading, profileError, navigate]);

  if (ready && user && profileError) {
    return (
      <div className="bg-hero flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 pb-24">
        <div
          role="alert"
          className="surface-card flex max-w-sm flex-col items-center gap-3 rounded-3xl px-8 py-7 text-center shadow-lift"
        >
          <PingMark variant="lime" size="lg" alt="Ping by DOT" />
          <h1 className="font-display text-xl font-bold">Could not load your profile</h1>
          <p className="text-sm text-muted-foreground">{profileError}</p>
          <div className="mt-2 flex w-full flex-col gap-2">
            <Button type="button" variant="hero" onClick={() => refreshProfile()}>
              Retry
            </Button>
            <Button asChild variant="outline">
              <Link to="/settings">Open Settings</Link>
            </Button>
          </div>
        </div>
      </div>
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
          <p className="text-sm font-medium text-muted-foreground">Opening your profile…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-hero flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 py-12 pb-28">
      <div className="surface-card mx-auto w-full max-w-md rounded-3xl border border-border/70 p-7 text-center shadow-lift">
        <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <User className="size-7" />
        </div>
        <h1 className="mt-4 font-display text-2xl font-extrabold tracking-tight">
          Your Ping Profile
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Sign in to open your profile, manage your Pings, Clips, and Moments, and customize your
          public builder handle.
        </p>
        <div className="mt-6 flex flex-col gap-2.5">
          <Button asChild variant="hero" size="lg" className="w-full rounded-full">
            <Link to="/login" search={{ next: "/profile" }}>
              Sign in to view profile
            </Link>
          </Button>
          <Button asChild variant="outline" size="lg" className="w-full rounded-full">
            <Link to="/signup" search={{ next: "/profile" }}>
              Create a Ping account
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm" className="mt-1 rounded-full">
            <Link to="/explore">Browse Explore instead →</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
