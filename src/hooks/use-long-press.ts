import { useEffect, useRef } from "react";
import { isExemptTarget, LONG_PRESS_MS, LONG_PRESS_SLOP_PX } from "@/lib/gestures";
import { fireHaptic } from "@/lib/haptics";

function isLongPressExempt(el: Element | null): boolean {
  if (!el) return true;
  // Allow long-press on stretched feed-card overlay links (`data-card-link="true"`)
  // while keeping normal interactive controls and text inputs strictly exempt.
  if (el.matches('a[data-card-link="true"]')) return false;
  if (el.closest("button,[role=button],[role=menuitem],input,textarea,select,video,audio,[data-no-gesture]")) {
    return true;
  }
  const anchor = el.closest("a");
  if (anchor && anchor.getAttribute("data-card-link") !== "true") {
    return true;
  }
  return isExemptTarget(anchor ? null : el);
}

/** Touch long-press shortcut. Cancels on movement (scrolling) or text selection; swallows the click that follows. */
export function useLongPress(onLongPress: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      clear();
      if (e.pointerType !== "touch") return;
      const t = e.target as Element | null;
      if (isLongPressExempt(t)) return;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        if (window.getSelection()?.toString()) return;
        fired.current = true;
        void fireHaptic("medium");
        onLongPress();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const o = origin.current;
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > LONG_PRESS_SLOP_PX) clear();
    },
    onPointerUp: clear,
    onPointerCancel: () => {
      clear();
      fired.current = false;
    },
    onContextMenu: (e: React.MouseEvent) => {
      if (fired.current) e.preventDefault();
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (fired.current) {
        e.preventDefault();
        e.stopPropagation();
        fired.current = false;
      }
    },
  };
}
