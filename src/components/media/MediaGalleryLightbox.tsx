import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { fireHaptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

export interface LightboxImageItem {
  url: string;
  alt?: string;
  caption?: string;
}

export interface MediaGalleryLightboxProps {
  items: LightboxImageItem[];
  initialIndex?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.25;
const DOUBLE_TAP_MS = 280;
const SWIPE_THRESHOLD_PX = 56;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function touchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

/**
 * Shared responsive image lightbox with pinch-to-zoom, double-tap zoom,
 * pan while zoomed, single-finger gallery swipe, keyboard navigation,
 * and accessible visible controls.
 */
export function MediaGalleryLightbox({
  items,
  initialIndex = 0,
  open,
  onOpenChange,
}: MediaGalleryLightboxProps) {
  const safeCount = items.length;
  const [index, setIndex] = useState(() => clamp(initialIndex, 0, Math.max(0, safeCount - 1)));
  const [scale, setScale] = useState(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [swipeDx, setSwipeDx] = useState(0);

  const lastTapAtRef = useRef(0);
  const pinchRef = useRef<{ startDist: number; startScale: number } | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    mode: "pan" | "swipe";
  } | null>(null);

  const resetTransform = useCallback(() => {
    setScale(1);
    setPan({ x: 0, y: 0 });
    setSwipeDx(0);
  }, []);

  useEffect(() => {
    if (open) {
      setIndex(clamp(initialIndex, 0, Math.max(0, safeCount - 1)));
      resetTransform();
    }
  }, [open, initialIndex, safeCount, resetTransform]);

  const goPrev = useCallback(() => {
    if (safeCount <= 1) return;
    setIndex((prev) => {
      const next = Math.max(0, prev - 1);
      if (next !== prev) {
        resetTransform();
        void fireHaptic("selection");
      }
      return next;
    });
  }, [safeCount, resetTransform]);

  const goNext = useCallback(() => {
    if (safeCount <= 1) return;
    setIndex((prev) => {
      const next = Math.min(safeCount - 1, prev + 1);
      if (next !== prev) {
        resetTransform();
        void fireHaptic("selection");
      }
      return next;
    });
  }, [safeCount, resetTransform]);

  const adjustZoom = useCallback((delta: number) => {
    setScale((prev) => {
      const next = clamp(Number((prev + delta).toFixed(2)), MIN_SCALE, MAX_SCALE);
      if (next <= MIN_SCALE) {
        setPan({ x: 0, y: 0 });
      }
      return next;
    });
  }, []);

  const toggleDoubleTapZoom = useCallback(() => {
    setScale((prev) => {
      const next = prev > 1.25 ? MIN_SCALE : DOUBLE_TAP_SCALE;
      if (next === MIN_SCALE) setPan({ x: 0, y: 0 });
      void fireHaptic("light");
      return next;
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goPrev();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goNext();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        adjustZoom(0.5);
      } else if (e.key === "-") {
        e.preventDefault();
        adjustZoom(-0.5);
      } else if (e.key === "0") {
        e.preventDefault();
        resetTransform();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, goPrev, goNext, adjustZoom, resetTransform]);

  if (safeCount === 0) return null;
  const current = items[clamp(index, 0, safeCount - 1)] ?? items[0]!;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      if (t1 && t2) {
        pinchRef.current = { startDist: touchDistance(t1, t2), startScale: scale };
        dragRef.current = null;
      }
      return;
    }

    if (e.touches.length === 1) {
      const t = e.touches[0];
      if (!t) return;
      const now = performance.now();
      if (now - lastTapAtRef.current < DOUBLE_TAP_MS) {
        lastTapAtRef.current = 0;
        toggleDoubleTapZoom();
        return;
      }
      lastTapAtRef.current = now;
      dragRef.current = {
        startX: t.clientX,
        startY: t.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
        mode: scale > 1.05 ? "pan" : "swipe",
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      if (!t1 || !t2) return;
      const dist = touchDistance(t1, t2);
      if (pinchRef.current.startDist > 0) {
        const nextScale = clamp(
          pinchRef.current.startScale * (dist / pinchRef.current.startDist),
          MIN_SCALE,
          MAX_SCALE,
        );
        setScale(nextScale);
        if (nextScale <= 1.02) {
          setPan({ x: 0, y: 0 });
        }
      }
      return;
    }

    if (e.touches.length === 1 && dragRef.current) {
      const t = e.touches[0];
      if (!t) return;
      const dx = t.clientX - dragRef.current.startX;
      const dy = t.clientY - dragRef.current.startY;
      if (dragRef.current.mode === "pan") {
        const maxPan = Math.max(0, (scale - 1) * 180);
        setPan({
          x: clamp(dragRef.current.startPanX + dx, -maxPan, maxPan),
          y: clamp(dragRef.current.startPanY + dy, -maxPan, maxPan),
        });
      } else if (safeCount > 1 && Math.abs(dx) > Math.abs(dy)) {
        setSwipeDx(clamp(dx, -140, 140));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchRef.current = null;
    if (dragRef.current?.mode === "swipe") {
      if (swipeDx <= -SWIPE_THRESHOLD_PX) {
        goNext();
      } else if (swipeDx >= SWIPE_THRESHOLD_PX) {
        goPrev();
      }
    }
    dragRef.current = null;
    setSwipeDx(0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-no-gesture="true"
        data-testid="media-gallery-lightbox"
        className="fixed inset-0 left-0 top-0 translate-x-0 translate-y-0 z-50 flex h-dvh w-screen max-w-none max-h-none flex-col justify-between rounded-none border-none bg-black/95 p-0 text-white [&>button:last-child]:hidden"
      >
        <DialogTitle className="sr-only">
          {current.caption || current.alt || `Image ${index + 1} of ${safeCount}`}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Interactive image viewer supporting pinch-to-zoom, double-tap zoom, and gallery navigation.
        </DialogDescription>

        {/* Top Bar */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-3 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 bg-gradient-to-b from-black/80 to-transparent">
          <div className="flex items-center gap-2 min-w-0">
            {safeCount > 1 && (
              <span
                data-testid="lightbox-counter"
                className="rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold tabular-nums"
              >
                {index + 1} / {safeCount}
              </span>
            )}
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-mono tabular-nums text-white/80">
              {Math.round(scale * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => adjustZoom(-0.5)}
              disabled={scale <= MIN_SCALE}
              aria-label="Zoom out"
              className="flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-40"
            >
              <ZoomOut className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => adjustZoom(0.5)}
              disabled={scale >= MAX_SCALE}
              aria-label="Zoom in"
              className="flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 disabled:opacity-40"
            >
              <ZoomIn className="size-4" />
            </button>
            {scale > MIN_SCALE && (
              <button
                type="button"
                onClick={resetTransform}
                aria-label="Reset zoom"
                className="flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
              >
                <RotateCcw className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Close image viewer"
              className="flex size-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Interactive Stage */}
        <div
          className={cn(
            "relative flex flex-1 items-center justify-center overflow-hidden px-2",
            scale > 1.05 ? "touch-none cursor-grab active:cursor-grabbing" : "touch-pan-y",
          )}
          onDoubleClick={toggleDoubleTapZoom}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
        >
          {safeCount > 1 && index > 0 && (
            <button
              type="button"
              onClick={goPrev}
              aria-label="Previous image"
              className="absolute left-3 z-20 flex size-11 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
            >
              <ChevronLeft className="size-5" />
            </button>
          )}

          <img
            src={current.url}
            alt={current.alt || current.caption || "Full-size image"}
            draggable={false}
            className="max-h-[78dvh] max-w-full select-none object-contain transition-transform duration-100 will-change-transform"
            style={{
              transform: `translate3d(${pan.x + swipeDx}px, ${pan.y}px, 0) scale(${scale})`,
            }}
          />

          {safeCount > 1 && index < safeCount - 1 && (
            <button
              type="button"
              onClick={goNext}
              aria-label="Next image"
              className="absolute right-3 z-20 flex size-11 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-sm hover:bg-black/80"
            >
              <ChevronRight className="size-5" />
            </button>
          )}
        </div>

        {/* Caption & Dots Footer */}
        <div className="relative z-20 flex flex-col items-center gap-2 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/80 to-transparent">
          {current.caption && (
            <p className="max-w-xl text-center text-xs sm:text-sm text-white/90 line-clamp-2">
              {current.caption}
            </p>
          )}
          {safeCount > 1 && (
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Gallery slides">
              {items.map((item, i) => (
                <button
                  key={`${item.url}-${i}`}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-label={`View image ${i + 1}`}
                  onClick={() => {
                    setIndex(i);
                    resetTransform();
                  }}
                  className={cn(
                    "h-2 rounded-full transition-all",
                    i === index ? "w-6 bg-white" : "w-2 bg-white/40 hover:bg-white/65",
                  )}
                />
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
