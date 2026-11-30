import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
  type TouchEvent,
} from "react";
import { Trash2 } from "lucide-react";
import {
  SWIPE_REVEAL_OFFSET_PX,
  computeSwipeOffset,
  computeSwipeProgress,
  determineSwipeAxis,
  resolveSwipeEnd,
  type SwipeAxis,
} from "@/lib/swipe-gesture";
import { cn } from "@/lib/utils";

export interface SwipeableNotificationItemProps {
  alertId: string;
  alertTitle: string;
  read: boolean;
  category: string;
  isRevealed: boolean;
  onRevealChange: (alertId: string | null) => void;
  onDelete: (alertId: string) => void;
  cardClassName?: string;
  children: ReactNode;
}

interface ActiveDragState {
  mode: "pointer" | "touch";
  pointerId: number | null;
  startX: number;
  startY: number;
  startOffset: number;
  lastX: number;
  lastTime: number;
  velocityX: number;
  axis: SwipeAxis;
  itemWidth: number;
}

const DELETE_EXIT_ANIMATION_MS = 180;

function triggerSwipeDeleteHaptic() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(14);
    } catch {
      // Ignore environments where Vibration API is blocked
    }
  }
}

export function SwipeableNotificationItem({
  alertId,
  alertTitle,
  read,
  category,
  isRevealed,
  onRevealChange,
  onDelete,
  cardClassName,
  children,
}: SwipeableNotificationItemProps) {
  const containerRef = useRef<HTMLLIElement | null>(null);
  const dragRef = useRef<ActiveDragState | null>(null);
  const didDragRef = useRef(false);
  const deleteTimerRef = useRef<number | null>(null);
  const offsetRef = useRef(0);

  const [offsetX, setOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const updateOffset = (next: number) => {
    offsetRef.current = next;
    setOffsetX(next);
  };

  useEffect(() => {
    if (!isDragging && !isDeleting) {
      updateOffset(isRevealed ? -SWIPE_REVEAL_OFFSET_PX : 0);
    }
  }, [isDeleting, isDragging, isRevealed]);

  useEffect(() => {
    return () => {
      if (deleteTimerRef.current !== null) {
        window.clearTimeout(deleteTimerRef.current);
      }
    };
  }, []);

  const commitDelete = (targetOffset?: number) => {
    if (isDeleting) return;
    const width = containerRef.current?.getBoundingClientRect().width || 320;
    setIsDeleting(true);
    setIsDragging(false);
    onRevealChange(null);
    updateOffset(targetOffset ?? -Math.max(width, 320));
    triggerSwipeDeleteHaptic();
    deleteTimerRef.current = window.setTimeout(() => {
      onDelete(alertId);
    }, DELETE_EXIT_ANIMATION_MS);
  };

  const startDrag = (
    mode: "pointer" | "touch",
    clientX: number,
    clientY: number,
    pointerId: number | null,
    target: EventTarget | null,
  ) => {
    if (isDeleting) return;
    if (dragRef.current) return;
    if (target instanceof Element && target.closest('[data-swipe-ignore="true"]')) {
      return;
    }
    const width = containerRef.current?.getBoundingClientRect().width || 320;
    didDragRef.current = false;
    dragRef.current = {
      mode,
      pointerId,
      startX: clientX,
      startY: clientY,
      startOffset: offsetRef.current,
      lastX: clientX,
      lastTime: performance.now(),
      velocityX: 0,
      axis: "undecided",
      itemWidth: width,
    };
  };

  const moveDrag = (
    mode: "pointer" | "touch",
    clientX: number,
    clientY: number,
    pointerId: number | null,
    captureTarget?: HTMLElement | null,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.mode !== mode) return;
    if (mode === "pointer" && drag.pointerId !== pointerId) return;

    const deltaX = clientX - drag.startX;
    const deltaY = clientY - drag.startY;

    if (drag.axis === "undecided") {
      const axis = determineSwipeAxis(deltaX, deltaY);
      if (axis === "undecided") return;
      drag.axis = axis;
      if (axis === "vertical") {
        dragRef.current = null;
        return;
      }
      // Horizontal swipe locked
      didDragRef.current = true;
      setIsDragging(true);
      if (
        mode === "pointer" &&
        pointerId !== null &&
        captureTarget &&
        typeof captureTarget.setPointerCapture === "function"
      ) {
        try {
          captureTarget.setPointerCapture(pointerId);
        } catch {
          // Ignore synthetic events without active pointer
        }
      }
    }

    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;

    const now = performance.now();
    const dt = now - drag.lastTime;
    if (dt >= 8) {
      const instantVelocity = (clientX - drag.lastX) / dt;
      drag.velocityX = drag.velocityX * 0.4 + instantVelocity * 0.6;
      drag.lastX = clientX;
      drag.lastTime = now;
    }

    const nextOffset = computeSwipeOffset(
      deltaX,
      drag.startOffset,
      Math.max(220, drag.itemWidth * 0.72),
    );
    updateOffset(nextOffset);
  };

  const finishDrag = (mode: "pointer" | "touch", pointerId: number | null, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.mode !== mode) return;
    if (mode === "pointer" && drag.pointerId !== pointerId) return;

    dragRef.current = null;
    setIsDragging(false);

    if (drag.axis !== "horizontal") {
      return;
    }

    if (cancelled) {
      updateOffset(isRevealed ? -SWIPE_REVEAL_OFFSET_PX : 0);
      return;
    }

    const pauseMs = performance.now() - drag.lastTime;
    const effectiveVelocity = pauseMs > 100 ? 0 : drag.velocityX;

    window.setTimeout(() => {
      didDragRef.current = false;
    }, 80);

    const result = resolveSwipeEnd({
      offsetX: offsetRef.current,
      velocityX: effectiveVelocity,
      itemWidth: drag.itemWidth,
    });

    if (result.outcome === "delete") {
      commitDelete(result.targetOffset);
    } else if (result.outcome === "reveal") {
      updateOffset(result.targetOffset);
      onRevealChange(alertId);
    } else {
      updateOffset(0);
      if (isRevealed) {
        onRevealChange(null);
      }
    }
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    startDrag("pointer", e.clientX, e.clientY, e.pointerId, e.target);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    moveDrag("pointer", e.clientX, e.clientY, e.pointerId, e.currentTarget);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    finishDrag("pointer", e.pointerId, false);
  };

  const handlePointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    finishDrag("pointer", e.pointerId, true);
  };

  const handleTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    startDrag("touch", touch.clientX, touch.clientY, null, e.target);
  };

  const handleTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    moveDrag("touch", touch.clientX, touch.clientY, null);
  };

  const handleTouchEnd = () => {
    finishDrag("touch", null, false);
  };

  const handleTouchCancel = () => {
    finishDrag("touch", null, true);
  };

  const itemWidth = containerRef.current?.getBoundingClientRect().width || 320;
  const { commitReady } = computeSwipeProgress(offsetX, itemWidth);
  const showBackdrop = offsetX < 0 || isDeleting;
  const swipeState = isDeleting
    ? "deleting"
    : isDragging
      ? "swiping"
      : isRevealed || offsetX <= -SWIPE_REVEAL_OFFSET_PX * 0.5
        ? "revealed"
        : "idle";

  return (
    <li
      ref={containerRef}
      data-testid={`push-alert-item-${alertId}`}
      data-read={read ? "true" : "false"}
      data-category={category}
      data-swipe-state={swipeState}
      className={cn(
        "relative overflow-hidden rounded-2xl transition-opacity duration-200",
        isDeleting && "opacity-0 pointer-events-none",
      )}
    >
      {/* Destructive swipe-to-delete reveal backdrop */}
      <div
        aria-hidden={!showBackdrop}
        data-testid={`push-alert-swipe-backdrop-${alertId}`}
        className={cn(
          "absolute inset-0 flex items-stretch justify-end rounded-2xl transition-colors duration-150",
          showBackdrop
            ? commitReady
              ? "bg-destructive text-destructive-foreground"
              : "bg-destructive/90 text-destructive-foreground"
            : "invisible opacity-0 pointer-events-none",
        )}
      >
        <button
          type="button"
          tabIndex={isRevealed && !isDeleting ? 0 : -1}
          data-testid={`push-alert-swipe-delete-${alertId}`}
          aria-label={`Delete notification "${alertTitle}"`}
          onClick={() => commitDelete()}
          className={cn(
            "flex h-full min-w-[84px] flex-col items-center justify-center gap-1 px-4 text-[11px] font-semibold text-destructive-foreground transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
            commitReady ? "scale-105" : "scale-100",
          )}
        >
          <Trash2 className="size-4" />
          <span>{isDragging && commitReady ? "Release" : "Delete"}</span>
        </button>
      </div>

      {/* Foreground swipeable notification card */}
      <div
        data-testid={`push-alert-swipe-surface-${alertId}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
        onClickCapture={(e) => {
          if (didDragRef.current) {
            didDragRef.current = false;
            e.preventDefault();
            e.stopPropagation();
            return;
          }
          if (
            isRevealed &&
            !(e.target instanceof Element && e.target.closest('[data-swipe-ignore="true"]'))
          ) {
            e.preventDefault();
            e.stopPropagation();
            onRevealChange(null);
          }
        }}
        style={{ transform: `translate3d(${offsetX}px, 0, 0)` }}
        className={cn(
          "relative rounded-2xl bg-card touch-pan-y select-none",
          isDragging
            ? "transition-none cursor-grabbing"
            : "transition-transform duration-200 ease-out",
        )}
      >
        <div
          className={cn(
            "group relative flex items-start gap-2 rounded-2xl border p-3.5 transition-all",
            cardClassName,
          )}
        >
          {children}
        </div>
      </div>
    </li>
  );
}
