import { useEffect } from "react";
import { createFileRoute, useNavigate, type SearchSchemaInput } from "@tanstack/react-router";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { PingMark } from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth";
import { authDestination, unwrapOnboardingDestination } from "@/lib/auth-return";
import { markWelcomeSeen, needsOnboarding } from "@/lib/pathways";
import { trackSessionRestoredOnce } from "@/lib/telemetry";
import { buildInternalNavigateOptions, pageHead } from "@/lib/site";

export const Route = createFileRoute("/welcome")({
  staticData: { sitemap: true },
  validateSearch: (search: SearchSchemaInput & { next?: unknown }) => ({
    ...(typeof search.next === "string" && search.next.trim()
      ? { next: authDestination(search.next) }
      : {}),
  }),
  head: () =>
    pageHead({
      title: "Welcome — Ping by DOT",
      description:
        "Discover Ping by DOT: connect with your world, discover what matters, and make something happen.",
      path: "/welcome",
    }),
  component: WelcomePage,
});

function WelcomePage() {
  const { ready, user, profile, profileLoading, profileError, refreshProfile } = useAuth();
  const { next: rawNext } = Route.useSearch();
  const next = rawNext ?? "/";
  const navigate = useNavigate();

  // Restore valid authenticated sessions directly into Ping without flashing logged-out slides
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

  if (ready && user && profileError) {
    return (
      <div className="bg-hero flex min-h-[calc(100dvh-5rem)] items-center justify-center px-4 pb-24">
        <div
          role="alert"
          className="surface-card flex max-w-sm flex-col items-center gap-3 rounded-3xl px-8 py-7 text-center shadow-lift"
        >
          <PingMark variant="lime" size="lg" alt="Ping by DOT" />
          <p className="text-sm font-medium text-destructive">{profileError}</p>
          <button
            type="button"
            onClick={() => refreshProfile()}
            className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
          >
            Retry loading profile
          </button>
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
          <p className="text-sm font-medium text-muted-foreground">Opening Ping…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-hero min-h-[calc(100dvh-5rem)] px-3.5 sm:px-6 py-5 pb-24 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <WelcomeCarousel
          nextPath={next}
          onCompleteOrSkip={() => {
            markWelcomeSeen();
            navigate({ to: "/" });
          }}
        />
      </div>
    </div>
  );
}
