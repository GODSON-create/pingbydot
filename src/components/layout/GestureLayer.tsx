import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import {
  classifyMobileHubsSignalsSwipe,
  classifySwipe,
  isExemptTarget,
  isMobileSwipeConflictTarget,
  isTopLevel,
  shouldRefresh,
  PULL_TRIGGER_PX,
} from "@/lib/gestures";
import { fireHaptic, prefersReducedMotion } from "@/lib/haptics";
import { useNavOverlay } from "@/lib/nav-overlay";

function canPullToRefreshOnPath(pathname: string): boolean {
  // Never hijack Clips vertical snap scroll container
  if (pathname === "/clips" || pathname.startsWith("/clips/")) return false;
  return (
    isTopLevel(pathname) || pathname === "/inbox" || pathname === "/hubs" || pathname === "/signals"
  );
}

/**
 * Touch-only gesture coordinator:
 * - Pull-to-refresh on top-level discovery & inbox routes (excluding /clips).
 * - Conflict-aware & edge-aware mobile leftward swipe revealing Hubs & Signals
 *   (and rightward swipe to dismiss cleanly).
 * - Edge-back swipe on non-top-level detail pages (leaving outer 20px OS edge untouched).
 */
export function GestureLayer() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const { activeOverlay, openOverlay, closeOverlays } = useNavOverlay();

  const [pull, setPull] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const overlayRef = useRef(activeOverlay);
  overlayRef.current = activeOverlay;

  useEffect(() => {
    let start: {
      x: number;
      y: number;
      t: number;
      exempt: boolean;
      swipeConflict: boolean;
      pulling: boolean;
    } | null = null;
    let pullDist = 0;
    let crossedThreshold = false;

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        start = null;
        return;
      }
      const t = e.touches[0];
      if (!t) return;

      const currentOverlay = overlayRef.current;
      // Never intercept touch gestures when Floating Chat, Create, or Notifications overlays are active
      if (currentOverlay !== "none" && currentOverlay !== "mobile-hubs-signals") {
        start = null;
        return;
      }

      const targetEl = e.target as Element | null;
      const scrollLocked =
        document.body.hasAttribute("data-scroll-locked") &&
        currentOverlay !== "mobile-hubs-signals";
      const exempt = isExemptTarget(targetEl) || scrollLocked;
      const swipeConflict =
        scrollLocked ||
        isMobileSwipeConflictTarget(
          targetEl,
          pathRef.current,
          t.clientX,
          window.innerWidth,
          currentOverlay === "mobile-hubs-signals",
        );

      start = {
        x: t.clientX,
        y: t.clientY,
        t: performance.now(),
        exempt,
        swipeConflict,
        pulling:
          currentOverlay === "none" &&
          window.scrollY <= 0 &&
          canPullToRefreshOnPath(pathRef.current),
      };
      pullDist = 0;
      crossedThreshold = false;
    };

    const onMove = (e: TouchEvent) => {
      if (!start || start.exempt || !start.pulling) return;
      const t = e.touches[0];
      if (!t) return;
      const dy = t.clientY - start.y;
      if (dy > 0 && Math.abs(t.clientX - start.x) < dy && window.scrollY <= 0) {
        pullDist = Math.min(dy * 0.5, PULL_TRIGGER_PX * 1.4);
        if (pullDist >= PULL_TRIGGER_PX && !crossedThreshold) {
          crossedThreshold = true;
          void fireHaptic("light");
        }
        setPull(pullDist);
      } else if (pullDist) {
        pullDist = 0;
        crossedThreshold = false;
        setPull(0);
      }
    };

    const onEnd = async (e: TouchEvent) => {
      const s = start;
      start = null;
      if (!s) return;
      const t = e.changedTouches[0];
      if (!t) {
        pullDist = 0;
        crossedThreshold = false;
        setPull(0);
        return;
      }

      const selection = window.getSelection()?.toString();
      if (pullDist) {
        const go =
          !s.exempt &&
          window.scrollY <= 0 &&
          pullDist >= PULL_TRIGGER_PX &&
          (shouldRefresh(window.scrollY, pullDist, pathRef.current) ||
            canPullToRefreshOnPath(pathRef.current));
        setPull(0);
        pullDist = 0;
        crossedThreshold = false;
        if (go) {
          setRefreshing(true);
          try {
            await qc.invalidateQueries({ refetchType: "active" });
            await router.invalidate();
            void fireHaptic("success");
          } finally {
            setRefreshing(false);
          }
        }
        return;
      }
      if (selection) return;

      const dx = t.clientX - s.x;
      const dy = t.clientY - s.y;
      const dt = performance.now() - s.t;
      const width = window.innerWidth;
      const isDrawerOpen = overlayRef.current === "mobile-hubs-signals";

      // 1. Mobile swipe left/right for secondary Hubs & Signals experience
      const mobileSecondaryAction = classifyMobileHubsSignalsSwipe({
        startX: s.x,
        dx,
        dy,
        dt,
        width,
        pathname: pathRef.current,
        isDrawerOpen,
        targetExempt: s.swipeConflict,
      });

      if (mobileSecondaryAction === "open_hubs_signals") {
        void fireHaptic("selection");
        openOverlay("mobile-hubs-signals");
        return;
      }
      if (mobileSecondaryAction === "close_hubs_signals") {
        void fireHaptic("selection");
        closeOverlays();
        return;
      }

      if (s.exempt || isDrawerOpen) return;

      // 2. Non-top-level detail-page edge-back gesture
      const r = classifySwipe({
        startX: s.x,
        dx,
        dy,
        dt,
        width,
        pathname: pathRef.current,
      });
      if (r === "back") {
        void fireHaptic("selection");
        if (window.history.length > 1) router.history.back();
        else navigate({ to: "/explore" });
      }
    };

    const onCancel = () => {
      start = null;
      pullDist = 0;
      crossedThreshold = false;
      setPull(0);
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: true });
    window.addEventListener("touchend", onEnd, { passive: true });
    window.addEventListener("touchcancel", onCancel, { passive: true });
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onCancel);
    };
  }, [navigate, qc, router, openOverlay, closeOverlays]);

  if (!pull && !refreshing) return null;
  const ready = pull >= PULL_TRIGGER_PX;
  const reduced = prefersReducedMotion();
  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-20 z-40 flex justify-center"
      style={{ transform: reduced ? undefined : `translateY(${refreshing ? 8 : pull / 2}px)` }}
    >
      <span className="glass inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium">
        <RefreshCw
          className={refreshing ? "size-4 motion-safe:animate-spin" : "size-4"}
          style={refreshing || reduced ? undefined : { transform: `rotate(${pull * 3}deg)` }}
        />
        {refreshing ? "Refreshing…" : ready ? "Release to refresh" : "Pull to refresh"}
      </span>
    </div>
  );
}
