import { pageHead } from "@/lib/site";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { z } from "zod";
import { PingMark } from "@/components/BrandLogo";
import { useAuth } from "@/lib/auth";
import { feedQuery } from "@/lib/pings";
import { WelcomeCarousel } from "@/components/onboarding/WelcomeCarousel";
import { HomeFeedView } from "@/components/home/HomeFeedView";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { hasSeenWelcome, markWelcomeSeen } from "@/lib/pathways";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  validateSearch: z.object({
    tab: z.enum(["foryou", "following", "latest", "trending", "opportunities"]).optional(),
    c: z
      .enum([
        "progress",
        "need",
        "offer",
        "opportunity",
        "idea",
        "question",
        "collaboration",
        "update",
        "launch",
        "milestone",
      ])
      .optional(),
    filter: z
      .enum(["all", "pings", "people", "moments", "communities", "signals", "opportunities"])
      .optional(),
    q: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(0).max(10000).optional().catch(undefined),
  }),
  loaderDeps: ({ search: { c, page } }) => ({ cat: c ?? null, page: page ?? 0 }),
  loader: ({ context, deps }) =>
    context.queryClient.ensureQueryData(feedQuery(deps.cat, deps.page)),
  head: () =>
    pageHead({
      title: "Ping — Home Feed",
      description:
        "Follow builders, share Pings and Moments, and stay connected with your network on Ping.",
      path: "/",
      card: "summary_large_image",
    }),
  component: HomeLandingRoute,
});

function HomeLandingRoute() {
  const { user, ready } = useAuth();
  const search = Route.useSearch();
  const initialPings = Route.useLoaderData();
  const [hydrated, setHydrated] = useState(false);
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [welcomeModalOpen, setWelcomeModalOpen] = useState(false);

  useEffect(() => {
    setHydrated(true);
    setWelcomeDismissed(hasSeenWelcome());
  }, []);

  if (!hydrated || !ready) {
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

  if (!user && !welcomeDismissed) {
    return (
      <WelcomeCarousel
        nextPath="/"
        onCompleteOrSkip={() => {
          markWelcomeSeen();
          setWelcomeDismissed(true);
        }}
      />
    );
  }

  return (
    <>
      <HomeFeedView
        initialPings={initialPings}
        initialTab={search.tab === "following" ? "following" : "foryou"}
        category={search.c ?? null}
        pageNum={search.page ?? 0}
        onOpenIntroSlides={() => setWelcomeModalOpen(true)}
      />

      <Dialog
        open={welcomeModalOpen}
        onOpenChange={(open) => {
          setWelcomeModalOpen(open);
          if (!open) {
            markWelcomeSeen();
          }
        }}
      >
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto border-none bg-transparent p-0 shadow-none">
          <DialogHeader className="sr-only">
            <DialogTitle>Welcome to Ping by DOT</DialogTitle>
          </DialogHeader>
          <WelcomeCarousel
            nextPath="/"
            onCompleteOrSkip={() => {
              markWelcomeSeen();
              setWelcomeModalOpen(false);
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
