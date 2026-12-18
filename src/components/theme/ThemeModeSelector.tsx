import { Check, Moon, Snowflake, Sun } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import {
  getAvailablePrimaryThemes,
  type PrimaryThemeCardOption,
  type PrimaryThemeId,
} from "@/lib/christmas-theme";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

interface ThemeModeSelectorProps {
  variant?: "full" | "compact";
  showSnowfallToggle?: boolean;
  className?: string;
}

function ThemePreviewArt({ option, compact }: { option: PrimaryThemeCardOption; compact: boolean }) {
  const isChristmas = option.id === "christmas";
  const isDark = option.id === "dark";

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-xl border",
        compact ? "h-12 p-1.5" : "h-24 p-2.5",
      )}
      style={{
        backgroundColor: option.swatches.canvas,
        borderColor: option.swatches.border,
      }}
      aria-hidden="true"
    >
      {/* Top editorial band */}
      <div
        className={cn(
          "flex items-center justify-between rounded-lg px-2",
          compact ? "h-4" : "h-7",
        )}
        style={{ backgroundColor: option.swatches.hero }}
      >
        <span
          className="h-1.5 w-8 rounded-full"
          style={{
            backgroundColor: isChristmas ? "#FFF5EA" : option.swatches.text,
            opacity: isChristmas ? 0.92 : 0.75,
          }}
        />
        <span className="flex items-center gap-1">
          {isChristmas && (
            <span
              className="size-1.5 rounded-full"
              style={{ backgroundColor: option.swatches.accent }}
            />
          )}
          <span
            className={cn("rounded-full", compact ? "size-2" : "size-2.5")}
            style={{
              backgroundColor: isChristmas ? "#FFFFFF" : option.swatches.primary,
            }}
          />
        </span>
      </div>

      {/* Frosted/clean card preview */}
      <div
        className={cn(
          "rounded-lg border px-2 flex flex-col justify-center",
          compact ? "mt-1 h-4" : "mt-2 h-10 gap-1.5",
        )}
        style={{
          backgroundColor: option.swatches.card,
          borderColor: option.swatches.border,
        }}
      >
        <div className="flex items-center justify-between">
          <span
            className="h-1.5 w-11 rounded-full"
            style={{ backgroundColor: option.swatches.text, opacity: 0.85 }}
          />
          <span
            className="h-1.5 w-4 rounded-full"
            style={{ backgroundColor: option.swatches.primary }}
          />
        </div>
        {!compact && (
          <span
            className="h-1 w-16 rounded-full"
            style={{ backgroundColor: option.swatches.text, opacity: isDark ? 0.35 : 0.3 }}
          />
        )}
      </div>

      {/* Delicate festive snow accents for Christmas preview */}
      {isChristmas && !compact && (
        <>
          <span className="pointer-events-none absolute right-3 top-2 size-1 rounded-full bg-white/80" />
          <span className="pointer-events-none absolute right-8 top-4 size-1 rounded-full bg-[#E9CE8A]/85" />
          <span className="pointer-events-none absolute left-10 top-1.5 size-1 rounded-full bg-white/75" />
        </>
      )}
    </div>
  );
}

function ThemeModeIcon({ id }: { id: PrimaryThemeId }) {
  if (id === "light") return <Sun className="size-3.5" />;
  if (id === "dark") return <Moon className="size-3.5" />;
  return <Snowflake className="size-3.5" />;
}

/**
 * Primary three-theme selector (Light, Dark, Christmas · Limited Edition)
 * with live visual surface previews and optional Snowfall motion toggle.
 */
export function ThemeModeSelector({
  variant = "full",
  showSnowfallToggle = true,
  className,
}: ThemeModeSelectorProps) {
  const { user } = useAuth();
  const { theme, resolvedTheme, snowfall, setTheme, updateAppearance } = useTheme();
  const options = getAvailablePrimaryThemes();
  const isCompact = variant === "compact";

  const activePrimary: PrimaryThemeId =
    theme === "christmas"
      ? "christmas"
      : theme === "light"
        ? "light"
        : theme === "dark"
          ? "dark"
          : resolvedTheme;

  const handleSelect = (opt: PrimaryThemeCardOption) => {
    setTheme(opt.id, user?.id);
    toast.success(
      opt.id === "christmas"
        ? "Christmas Edition enabled"
        : `${opt.name} theme enabled`,
    );
  };

  const handleToggleSnowfall = () => {
    const next = !snowfall;
    updateAppearance({ snowfall: next }, user?.id);
    toast.success(next ? "Gentle snowfall enabled" : "Snowfall paused");
  };

  return (
    <div className={cn("space-y-3", className)}>
      <div
        role="radiogroup"
        aria-label="Ping theme mode"
        className={cn(
          "grid gap-2.5",
          isCompact ? "grid-cols-3" : "grid-cols-1 sm:grid-cols-3",
        )}
      >
        {options.map((opt) => {
          const isSelected = activePrimary === opt.id;
          const isChristmas = opt.id === "christmas";
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              data-testid={`primary-theme-${opt.id}`}
              onClick={() => handleSelect(opt)}
              className={cn(
                "group relative flex flex-col overflow-hidden text-left rounded-2xl border transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isCompact ? "p-2" : "p-3.5",
                isSelected
                  ? "border-primary bg-primary/8 ring-2 ring-primary/25 shadow-sm"
                  : "border-border bg-card/80 hover:bg-secondary/50",
              )}
            >
              {isCompact && isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 z-10 flex size-4 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm"
                >
                  <Check className="size-2.5 stroke-[3]" />
                </span>
              )}

              <ThemePreviewArt option={opt} compact={isCompact} />

              <div className={cn("w-full min-w-0", isCompact ? "mt-2" : "mt-3")}>
                <div className="flex items-center justify-between gap-1 min-w-0">
                  <span
                    className={cn(
                      "inline-flex min-w-0 items-center gap-1 font-display font-bold text-foreground",
                      isCompact ? "text-[11px]" : "text-xs",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center justify-center",
                        isChristmas ? "text-[#8A1826] dark:text-[#E7A6AE]" : "text-primary",
                      )}
                    >
                      <ThemeModeIcon id={opt.id} />
                    </span>
                    <span className="truncate">{opt.name}</span>
                  </span>
                  {!isCompact && isSelected && <Check className="size-3.5 shrink-0 text-primary" />}
                </div>

                {!isCompact && (
                  <>
                    <div className="mt-1 flex items-center gap-1.5">
                      <span className="text-[11px] font-medium text-foreground/80">
                        {opt.tagline}
                      </span>
                      {opt.badge && (
                        <span className="rounded-md border border-[#CFA954]/50 bg-[#CFA954]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#7A1320] dark:text-[#E9CE8A]">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                      {opt.description}
                    </p>
                  </>
                )}

                {isCompact && opt.badge && (
                  <p className="mt-0.5 truncate text-[9px] font-semibold uppercase tracking-wider text-[#8A1826] dark:text-[#E9CE8A]">
                    Limited
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {showSnowfallToggle && resolvedTheme === "christmas" && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#CFA954]/35 bg-secondary/45 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
              <Snowflake className="size-3.5 text-primary shrink-0" />
              <span>Gentle Snowfall</span>
            </p>
            <p className="text-[11px] text-muted-foreground">
              Subtle falling snow on Home, Onboarding &amp; Auth
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={snowfall}
            aria-label="Toggle Christmas snowfall"
            data-testid="christmas-snowfall-switch"
            onClick={handleToggleSnowfall}
            className={cn(
              "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors",
              snowfall ? "bg-primary justify-end" : "bg-muted-foreground/30 justify-start",
            )}
          >
            <span className="size-5 rounded-full bg-background shadow-sm" />
          </button>
        </div>
      )}
    </div>
  );
}
