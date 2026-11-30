import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Tactile bottom-sheet grab handle used at the top of creation sheets and modals.
 */
export function SheetGrabHandle({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("mx-auto mb-3 h-1 w-10 rounded-full bg-border/80", className)}
    />
  );
}

/**
 * Unified rounded field container inspired by modern mobile creation sheets:
 * groups related inputs (e.g. Name + Description + Slug) inside one soft surface
 * with hairline internal dividers instead of stacked bordered input boxes.
 */
export function InlineFieldGroup({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[1.5rem] border border-border/70 bg-secondary/45 dark:bg-secondary/30 divide-y divide-border/60 transition-colors focus-within:border-primary/50",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * Single row inside an InlineFieldGroup with a crisp leading icon tile and borderless input slot.
 */
export function InlineFieldRow({
  icon,
  label,
  htmlFor,
  error,
  trailing,
  children,
  className,
}: {
  icon?: ReactNode;
  label?: string;
  htmlFor?: string;
  error?: string | undefined;
  trailing?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("px-4 py-3.5 transition-colors focus-within:bg-card/55", className)}>
      <div className="flex items-start gap-3">
        {icon && (
          <div
            aria-hidden="true"
            className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-background/85 text-primary shadow-xs border border-border/50"
          >
            {icon}
          </div>
        )}
        <div className="min-w-0 flex-1">
          {label && (
            <label
              htmlFor={htmlFor}
              className="block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1"
            >
              {label}
            </label>
          )}
          {children}
          {error && (
            <p role="alert" className="mt-1 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
        </div>
        {trailing && <div className="shrink-0 self-center">{trailing}</div>}
      </div>
    </div>
  );
}

/**
 * Visual selection card replacing generic <select> dropdowns and raw radio lists.
 * Uses subtle emerald/gold active states with generous >= 44px touch target sizing.
 */
export function VisualOptionCard({
  selected,
  onClick,
  icon,
  title,
  subtitle,
  badge,
  disabled,
  className,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      className={cn(
        "group relative flex min-h-[56px] w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        selected
          ? "border-primary bg-primary/10 text-foreground shadow-xs"
          : "border-border/75 bg-card/80 text-foreground hover:border-border hover:bg-secondary/50",
        disabled && "opacity-50 cursor-not-allowed",
        className,
      )}
    >
      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-xl text-base transition-colors",
            selected
              ? "bg-primary/18 text-primary"
              : "bg-secondary/80 text-muted-foreground group-hover:text-foreground",
          )}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold leading-snug text-foreground">{title}</span>
          {badge && (
            <span
              className={cn(
                "text-[10px] font-bold uppercase tracking-wider shrink-0",
                selected ? "text-primary" : "text-muted-foreground",
              )}
            >
              {badge}
            </span>
          )}
        </span>
        {subtitle && (
          <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">
            {subtitle}
          </span>
        )}
      </span>
    </button>
  );
}

/**
 * Tactile horizontal/grid contextual Setting Tile (inspired by modern room creation sheets).
 */
export function SettingTileCard({
  icon,
  title,
  description,
  control,
  active = false,
  className,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  control: ReactNode;
  active?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col justify-between gap-3 rounded-[1.35rem] border p-4 transition-colors",
        active
          ? "border-primary/45 bg-primary/8"
          : "border-border/70 bg-secondary/35 dark:bg-secondary/25",
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-9 items-center justify-center rounded-xl border border-border/50 bg-background/90",
            active ? "text-primary" : "text-muted-foreground",
          )}
        >
          {icon}
        </span>
        <div className="shrink-0">{control}</div>
      </div>
      <div>
        <p className="text-sm font-bold text-foreground leading-tight">{title}</p>
        <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
  );
}

/**
 * Clean grouped settings section card (inspired by modern iOS/fintech grouped lists):
 * crisp section heading outside + soft rounded card with inset hairline dividers inside.
 */
export function SettingsGroupSection({
  title,
  subtitle,
  action,
  children,
  className,
  "data-testid": testId,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}) {
  return (
    <section className={cn("mt-7 space-y-2.5", className)} data-testid={testId}>
      <div className="flex items-end justify-between gap-3 px-1">
        <div>
          <h2 className="font-display text-base font-bold tracking-tight text-foreground">
            {title}
          </h2>
          {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="surface-card overflow-hidden rounded-[1.5rem] border border-border/70 divide-y divide-border/55">
        {children}
      </div>
    </section>
  );
}

/**
 * Individual row inside a SettingsGroupSection with icon tile, title/subtitle, and right control/chevron.
 */
export function SettingsGroupRow({
  icon,
  title,
  subtitle,
  trailing,
  onClick,
  showChevron = false,
  className,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  trailing?: ReactNode;
  onClick?: () => void;
  showChevron?: boolean;
  className?: string;
}) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary/80 text-foreground"
      >
        {icon}
      </span>
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-sm font-semibold text-foreground leading-snug">{title}</span>
        {subtitle && (
          <span className="mt-0.5 block text-xs text-muted-foreground leading-snug">
            {subtitle}
          </span>
        )}
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
      {showChevron && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex min-h-[60px] w-full items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-secondary/45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          className,
        )}
      >
        {inner}
      </button>
    );
  }

  return (
    <div className={cn("flex min-h-[60px] items-center gap-3.5 px-4 py-3.5", className)}>
      {inner}
    </div>
  );
}
