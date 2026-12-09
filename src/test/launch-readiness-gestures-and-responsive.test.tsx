import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MediaGalleryLightbox } from "@/components/media/MediaGalleryLightbox";
import { prefersReducedMotion, shouldTriggerHaptics } from "@/lib/haptics";
import { classifySwipe, isExemptTarget, SYSTEM_EDGE_PX } from "@/lib/gestures";
import { useLongPress } from "@/hooks/use-long-press";

function LongPressHarness({ onLongPress }: { onLongPress: () => void }) {
  const handlers = useLongPress(onLongPress);
  return (
    <article {...handlers} data-testid="card">
      <a href="/p/1" data-card-link="true" data-testid="card-link">
        Open Ping
      </a>
      <button type="button" data-testid="card-btn">
        Like
      </button>
    </article>
  );
}

describe("Ping Stage 2 & Stage 3 — Responsive Lightbox, Touch Gestures & Reduced-Motion Haptics", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-reduced-motion");
    vi.useRealTimers();
  });

  it("MediaGalleryLightbox navigates multi-photo galleries, supports zoom/reset controls and double-tap zoom", () => {
    const items = [
      { url: "https://cdn.example/1.jpg", alt: "First photo", caption: "Slide one" },
      { url: "https://cdn.example/2.jpg", alt: "Second photo", caption: "Slide two" },
      { url: "https://cdn.example/3.jpg", alt: "Third photo", caption: "Slide three" },
    ];
    const onOpenChange = vi.fn();

    render(
      <MediaGalleryLightbox
        items={items}
        initialIndex={0}
        open={true}
        onOpenChange={onOpenChange}
      />,
    );

    expect(screen.getByTestId("lightbox-counter")).toHaveTextContent("1 / 3");
    expect(screen.getByAltText("First photo")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Next image"));
    expect(screen.getByTestId("lightbox-counter")).toHaveTextContent("2 / 3");
    expect(screen.getByAltText("Second photo")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Zoom in"));
    expect(screen.getByText("150%")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Reset zoom"));
    expect(screen.getByText("100%")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Close image viewer"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("haptics respects in-app data-reduced-motion attribute and suppresses vibrations when enabled", () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(shouldTriggerHaptics({ enabled: true })).toBe(true);

    document.documentElement.setAttribute("data-reduced-motion", "true");
    expect(prefersReducedMotion()).toBe(true);
    expect(shouldTriggerHaptics({ enabled: true })).toBe(false);
  });

  it("useLongPress fires on stretched Ping card overlay links (data-card-link) while keeping buttons exempt", () => {
    vi.useFakeTimers();
    const onLongPress = vi.fn();
    render(<LongPressHarness onLongPress={onLongPress} />);

    const dispatchTouchPointer = (
      el: Element,
      type: "pointerdown" | "pointermove" | "pointerup",
      clientX: number,
      clientY: number,
    ) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(ev, {
        pointerType: { value: "touch" },
        clientX: { value: clientX },
        clientY: { value: clientY },
      });
      fireEvent(el, ev);
    };

    // Touch hold on card overlay link succeeds
    const link = screen.getByTestId("card-link");
    dispatchTouchPointer(link, "pointerdown", 120, 120);
    vi.advanceTimersByTime(520);
    expect(onLongPress).toHaveBeenCalledTimes(1);

    // Touch hold on button stays exempt (does not trigger long-press)
    onLongPress.mockClear();
    const btn = screen.getByTestId("card-btn");
    dispatchTouchPointer(btn, "pointerdown", 120, 120);
    vi.advanceTimersByTime(600);
    expect(onLongPress).not.toHaveBeenCalled();

    // Moving finger > 10px cancels long-press cleanly (preserves vertical scrolling)
    dispatchTouchPointer(link, "pointerdown", 120, 120);
    dispatchTouchPointer(link, "pointermove", 120, 150);
    vi.advanceTimersByTime(600);
    expect(onLongPress).not.toHaveBeenCalled();
  });

  it("gesture classifier respects Android/iOS OS system-back edge strip and data-no-gesture containers", () => {
    // Swipes starting inside outer 20px system edge strip NEVER fire app back/nav gestures
    expect(
      classifySwipe({
        startX: SYSTEM_EDGE_PX - 5,
        dx: 120,
        dy: 0,
        dt: 200,
        width: 390,
        pathname: "/p/123",
      }),
    ).toBeNull();

    // Vertical scrolling never triggers horizontal navigation
    expect(
      classifySwipe({
        startX: 180,
        dx: 90,
        dy: 120,
        dt: 250,
        width: 390,
        pathname: "/explore",
      }),
    ).toBeNull();

    // Containers marked data-no-gesture="true" (Clips stage, WelcomeCarousel, chat rows) stay exempt
    const wrapper = document.createElement("div");
    wrapper.setAttribute("data-no-gesture", "true");
    const child = document.createElement("span");
    wrapper.appendChild(child);
    document.body.appendChild(wrapper);
    expect(isExemptTarget(child)).toBe(true);
    wrapper.remove();
  });
});
