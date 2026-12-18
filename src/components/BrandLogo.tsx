import { useState } from "react";
import { BRAND_MARK_PNGS, BRAND_MARK_SVGS, type BrandVariant } from "@/lib/brand";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";

const SIZE_CLASSES = {
  xs: "size-5.5 rounded-md",
  sm: "size-7 rounded-lg",
  md: "size-9 rounded-xl",
  lg: "size-12 rounded-2xl",
  xl: "size-16 rounded-3xl",
  "2xl": "size-24 rounded-[1.75rem]",
} as const;

export function PingMark({
  variant,
  size = "md",
  className,
  alt = "PING official mark",
}: {
  variant?: BrandVariant;
  size?: keyof typeof SIZE_CLASSES;
  className?: string;
  alt?: string;
}) {
  const { resolvedTheme } = useTheme();
  const effectiveVariant: BrandVariant =
    variant ?? (resolvedTheme === "christmas" ? "gold" : "lime");
  const resolvedVariant: BrandVariant =
    resolvedTheme === "christmas" && variant === "lime" ? "gold" : effectiveVariant;
  const [useFallbackSvg, setUseFallbackSvg] = useState(false);
  const src = useFallbackSvg ? BRAND_MARK_SVGS[resolvedVariant] : BRAND_MARK_PNGS[resolvedVariant];

  return (
    <img
      src={src}
      alt={alt}
      onError={() => {
        if (!useFallbackSvg) setUseFallbackSvg(true);
      }}
      className={cn(
        "shrink-0 object-contain select-none shadow-sm",
        resolvedTheme === "christmas" && "ring-1 ring-[#CFA954]/45",
        SIZE_CLASSES[size],
        className,
      )}
    />
  );
}

export function BrandLogo({
  className,
  compact = false,
  variant,
}: {
  className?: string;
  compact?: boolean;
  variant?: BrandVariant;
}) {
  const { resolvedTheme } = useTheme();
  const effectiveVariant: BrandVariant =
    variant ?? (resolvedTheme === "christmas" ? "gold" : "lime");

  if (compact) {
    return (
      <span className={cn("inline-flex items-center justify-center", className)}>
        <PingMark variant={effectiveVariant} size="md" alt="Ping by DOT" />
      </span>
    );
  }

  const subColor =
    effectiveVariant === "gold"
      ? "text-gold christmas:text-[#8A1826]"
      : effectiveVariant === "silver"
        ? "text-muted-foreground"
        : "text-primary";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <PingMark variant={effectiveVariant} size="md" alt="Ping by DOT" />
      <span className="inline-flex items-baseline gap-1.5">
        <span className="font-display text-xl font-extrabold tracking-tight text-foreground">
          Ping
        </span>
        <span className={cn("text-[10px] font-bold uppercase tracking-widest", subColor)}>
          BY DOT
        </span>
      </span>
    </span>
  );
}
