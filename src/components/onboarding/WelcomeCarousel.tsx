import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandLogo, PingMark } from "@/components/BrandLogo";
import { GoogleButton } from "@/components/AuthShell";
import { OnboardingVisualStage } from "@/components/first-impression/PingIllustrations";
import {
  FIRST_IMPRESSION_SLIDES,
  resolveSwipeDirection,
  stepOnboardingSlide,
} from "@/lib/first-impression";
import { markWelcomeSeen } from "@/lib/pathways";
import { trackEvent } from "@/lib/telemetry";
import { cn } from "@/lib/utils";

export function WelcomeCarousel({
  nextPath = "/",
  onCompleteOrSkip,
}: {
  nextPath?: string;
  onCompleteOrSkip: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<"forward" | "back">("forward");
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const viewedRef = useRef<Set<number>>(new Set());

  const totalSlides = FIRST_IMPRESSION_SLIDES.length;
  const active = FIRST_IMPRESSION_SLIDES[index]!;
  const isLastSlide = index === totalSlides - 1;

  useEffect(() => {
    if (viewedRef.current.has(index)) return;
    viewedRef.current.add(index);
    trackEvent("welcome_slide_viewed", { slide: index + 1, slide_id: active.id });
  }, [index, active.id]);

  const goTo = useCallback(
    (nextIndex: number) => {
      const clamped = Math.max(0, Math.min(totalSlides - 1, nextIndex));
      if (clamped === index) return;
      setDirection(clamped > index ? "forward" : "back");
      setIndex(clamped);
    },
    [index, totalSlides],
  );

  const handleNext = useCallback(() => {
    setDirection("forward");
    setIndex((current) => stepOnboardingSlide(current, "next", totalSlides));
  }, [totalSlides]);

  const handlePrev = useCallback(() => {
    setDirection("back");
    setIndex((current) => stepOnboardingSlide(current, "prev", totalSlides));
  }, [totalSlides]);

  const handleSkip = () => {
    trackEvent("welcome_skipped", { slide: index + 1 });
    markWelcomeSeen();
    onCompleteOrSkip();
  };

  const handleAuthAction = () => {
    markWelcomeSeen();
  };

  const onTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartX.current = touch.clientX;
    touchStartY.current = touch.clientY;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - touchStartX.current;
    const dy = touch.clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;
    const swipe = resolveSwipeDirection(dx, dy);
    if (swipe === "next") handleNext();
    else if (swipe === "prev") handlePrev();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      handleNext();
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      handlePrev();
    } else if (e.key === "Home") {
      e.preventDefault();
      goTo(0);
    } else if (e.key === "End") {
      e.preventDefault();
      goTo(totalSlides - 1);
    }
  };

  return (
    <div
      data-no-gesture="true"
      className="relative flex min-h-dvh w-full flex-col justify-between bg-[#FBFDFB] text-foreground dark:bg-[#08120F] christmas:bg-[#FBF6F3] lg:items-center lg:justify-center lg:bg-[#EEF4F0] lg:dark:bg-[#060E0B] lg:christmas:bg-[#F4E7E3] lg:p-8"
    >
      {/* Subtle atmospheric top wash on mobile */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_85%_70%_at_50%_0%,rgba(22,153,86,0.10),transparent_72%)] dark:bg-[radial-gradient(ellipse_85%_70%_at_50%_0%,rgba(199,243,107,0.08),transparent_72%)] christmas:bg-[radial-gradient(ellipse_85%_70%_at_50%_0%,rgba(124,19,32,0.16),transparent_72%)]"
      />

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-[460px] flex-col justify-between px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] lg:min-h-0 lg:max-w-[960px] lg:grid lg:grid-cols-[1.08fr_0.92fr] lg:items-stretch lg:overflow-hidden lg:rounded-[34px] lg:border lg:border-border/70 lg:bg-card lg:p-4 lg:shadow-[0_32px_90px_-34px_rgba(10,36,27,0.28)] lg:christmas:shadow-[0_32px_90px_-34px_rgba(107,14,26,0.34)]">
        {/* LEFT / PRIMARY MOBILE ONBOARDING COLUMN */}
        <section
          aria-roledescription="carousel"
          aria-label="Ping welcome slides"
          tabIndex={0}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          onKeyDown={onKeyDown}
          className="flex flex-1 flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:rounded-[26px] lg:bg-[#F7FBF8] lg:dark:bg-[#0C1D17] lg:christmas:bg-[#FFF9F6] lg:p-8"
        >
          {/* Top navigation bar: Back button (steps 2-3) or Ping mark (step 1) + Skip */}
          <div className="flex items-center justify-between min-h-11">
            {index > 0 ? (
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous slide"
                className="inline-flex size-11 -ml-2 items-center justify-center rounded-full text-foreground/80 transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ArrowLeft className="size-5" />
              </button>
            ) : (
              <div className="inline-flex items-center gap-2">
                <PingMark variant="lime" size="sm" alt="Ping" />
                <span className="font-display text-base font-extrabold tracking-tight text-foreground lg:hidden">
                  Ping
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={handleSkip}
              className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/80 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Skip
            </button>
          </div>

          {/* Centerpiece visual + crisp editorial copy */}
          <div
            key={active.id}
            className={cn(
              "my-auto flex flex-col items-center py-4 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300",
              direction === "forward"
                ? "motion-safe:slide-in-from-right-4"
                : "motion-safe:slide-in-from-left-4",
            )}
          >
            <OnboardingVisualStage slideIndex={index} />

            <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.18em] text-[#138A4B] dark:text-[#C7F36B] christmas:text-[#8A1826]">
              {active.eyebrow}
            </p>
            <h1 className="mt-2 font-display text-[30px] sm:text-[34px] font-extrabold leading-[1.08] tracking-[-0.025em] text-foreground">
              {active.title}
            </h1>
            <p className="mt-3 max-w-[33ch] text-[15px] leading-relaxed text-muted-foreground">
              {active.description}
            </p>
          </div>

          {/* Bottom progress indicator & thumb-zone CTA */}
          <div className="space-y-4 pt-2">
            {/* Step progress bar (Reference 3 emerald pill indicator) */}
            <div className="flex flex-col items-center gap-1.5">
              <div
                className="flex items-center justify-center gap-2"
                role="tablist"
                aria-label="Choose welcome slide"
              >
                {FIRST_IMPRESSION_SLIDES.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    aria-label={`Slide ${i + 1} of ${totalSlides}: ${s.title}`}
                    onClick={() => goTo(i)}
                    className="inline-flex h-7 items-center justify-center px-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-full"
                  >
                    <span
                      className={cn(
                        "block h-2 rounded-full transition-all duration-300",
                        i === index
                          ? "w-7 bg-[#138A4B] dark:bg-[#C7F36B] christmas:bg-[#8A1826]"
                          : "w-2 bg-foreground/20 hover:bg-foreground/40",
                      )}
                    />
                  </button>
                ))}
              </div>
              <span className="sr-only" aria-live="polite">
                Slide {index + 1} of {totalSlides}
              </span>
            </div>

            {/* Primary CTA: Continue (slides 1-2) or Get Started (slide 3) */}
            {isLastSlide ? (
              <Button
                asChild
                size="lg"
                className="h-[54px] w-full rounded-full bg-[#138A4B] text-[15px] font-semibold text-white shadow-[0_14px_30px_-10px_rgba(19,138,75,0.55)] transition-all hover:bg-[#0F733E] active:scale-[0.99] dark:bg-[#C7F36B] dark:text-[#0B221A] dark:hover:bg-[#d4f784] christmas:bg-[#7C1320] christmas:text-white christmas:shadow-[0_14px_30px_-10px_rgba(107,14,26,0.55)] christmas:hover:bg-[#5E0D17]"
              >
                <Link
                  to="/signup"
                  search={{ next: nextPath }}
                  onClick={handleAuthAction}
                >
                  <span>{active.ctaLabel}</span>
                  <ArrowRight className="size-4.5" />
                </Link>
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                onClick={handleNext}
                className="h-[54px] w-full rounded-full bg-[#138A4B] text-[15px] font-semibold text-white shadow-[0_14px_30px_-10px_rgba(19,138,75,0.55)] transition-all hover:bg-[#0F733E] active:scale-[0.99] dark:bg-[#C7F36B] dark:text-[#0B221A] dark:hover:bg-[#d4f784] christmas:bg-[#7C1320] christmas:text-white christmas:shadow-[0_14px_30px_-10px_rgba(107,14,26,0.55)] christmas:hover:bg-[#5E0D17]"
              >
                <span>{active.ctaLabel}</span>
                <ArrowRight className="size-4.5" />
              </Button>
            )}

            {/* Existing account sign-in row on mobile */}
            <p className="text-center text-sm text-muted-foreground lg:hidden">
              Already have an account?{" "}
              <Link
                to="/login"
                search={{ next: nextPath }}
                onClick={handleAuthAction}
                className="font-semibold text-foreground underline-offset-4 hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </section>

        {/* RIGHT / DESKTOP DIRECT ENTRY PANEL (also keeps legal & direct auth links clean) */}
        <aside className="hidden lg:flex flex-col justify-between p-8 xl:p-10">
          <div className="flex items-center justify-between">
            <BrandLogo />
            <span className="text-xs font-semibold text-muted-foreground">
              Step {index + 1} / {totalSlides}
            </span>
          </div>

          <div className="my-auto space-y-6 py-8">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#138A4B] dark:text-[#C7F36B] christmas:text-[#8A1826]">
                Get started with Ping
              </p>
              <h2 className="font-display text-3xl font-extrabold tracking-tight text-foreground leading-[1.12]">
                Your next conversation starts here.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Join communities, publish Pings, and message people directly in seconds.
              </p>
            </div>

            <div className="space-y-3">
              <GoogleButton
                next={nextPath}
                label="Continue with Google"
                variant="hero"
                onBeforeAuth={handleAuthAction}
              />

              <Button
                asChild
                variant="outline"
                className="h-12 w-full rounded-full border-border/80 text-sm font-semibold hover:bg-secondary/70"
              >
                <Link
                  to="/signup"
                  search={{ next: nextPath }}
                  onClick={handleAuthAction}
                >
                  <Mail className="size-4" />
                  Continue with email
                </Link>
              </Button>
            </div>

            <div className="flex items-center justify-between border-t border-border/60 pt-5 text-sm">
              <span className="text-muted-foreground">Already have an account?</span>
              <Link
                to="/login"
                search={{ next: nextPath }}
                onClick={handleAuthAction}
                className="font-semibold text-foreground hover:underline underline-offset-4"
              >
                Sign in
              </Link>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-muted-foreground">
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
        </aside>

        {/* Compact mobile legal note */}
        <p className="mt-3 text-center text-[11px] text-muted-foreground/80 lg:hidden">
          By continuing, you agree to our{" "}
          <Link to="/terms" className="underline hover:text-foreground">
            Terms
          </Link>{" "}
          &amp;{" "}
          <Link to="/privacy" className="underline hover:text-foreground">
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
