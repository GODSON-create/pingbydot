import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { useLocation } from "@tanstack/react-router";
import {
  buildSnowflakes,
  getSnowfallDensity,
  shouldRenderSnowfall,
} from "@/lib/christmas-theme";
import { useTheme } from "@/lib/theme";

/**
 * Restrained, lightweight seasonal snowfall overlay for Ping Christmas Edition.
 * - Uses only GPU-composited `transform` and `opacity` keyframes.
 * - Strict `pointer-events-none` so touch, scrolling, navigation, and media controls
 *   are never obstructed.
 * - Automatically disabled on `/clips` and `/live`, when `prefers-reduced-motion` is enabled,
 *   when in-app Reduced Motion is enabled, or when the user toggles Snowfall off.
 */
export function ChristmasSnowfall() {
  const { resolvedTheme, snowfall, reducedMotion } = useTheme();
  const { pathname } = useLocation();
  const [osReducedMotion, setOsReducedMotion] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setOsReducedMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const visible = shouldRenderSnowfall({
    resolvedTheme,
    snowfallEnabled: snowfall,
    reducedMotion: reducedMotion || osReducedMotion,
    pathname,
  });

  const density = getSnowfallDensity(pathname);
  const flakes = useMemo(() => buildSnowflakes(density), [density]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="christmas-snowfall"
      data-density={density}
      className="pointer-events-none fixed inset-0 z-[35] overflow-hidden select-none"
    >
      {flakes.map((flake) => {
        const style = {
          left: `${flake.leftPercent}%`,
          width: `${flake.sizePx}px`,
          height: `${flake.sizePx}px`,
          "--flake-duration": `${flake.durationSec}s`,
          "--flake-delay": `${flake.delaySec}s`,
          "--flake-drift": `${flake.driftPx}px`,
          "--flake-opacity": String(flake.opacity),
        } as CSSProperties;

        if (flake.variant === "crystal") {
          return (
            <svg
              key={flake.id}
              viewBox="0 0 16 16"
              fill="none"
              style={style}
              className="ping-snowflake text-[#9A2635]/40 drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]"
            >
              <path
                d="M8 1.5V14.5M1.5 8H14.5M3.4 3.4L12.6 12.6M12.6 3.4L3.4 12.6"
                stroke="currentColor"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </svg>
          );
        }

        return (
          <span
            key={flake.id}
            style={style}
            className="ping-snowflake rounded-full bg-white/90 ring-1 ring-[#8A1826]/18 shadow-[0_0_6px_rgba(255,255,255,0.9)]"
          />
        );
      })}
    </div>
  );
}
