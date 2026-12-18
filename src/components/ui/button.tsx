import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { fireHaptic, type HapticPattern } from "@/lib/haptics";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-semibold cursor-pointer transition-[transform,background-color,box-shadow,color] duration-200 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-sm hover:brightness-105 hover:shadow-[0_0_16px_rgba(199,243,107,0.3)] christmas:hover:shadow-[0_10px_24px_-10px_rgba(124,19,32,0.5)] hover:-translate-y-0.5",
        hero: "bg-lime text-lime-foreground border-[1.5px] border-foreground/80 shadow-[3px_3px_0_var(--foreground)] dark:border-lime/40 dark:shadow-[0_0_16px_rgba(199,243,107,0.25)] christmas:border-[#CFA954]/55 christmas:shadow-[0_12px_26px_-10px_rgba(107,14,26,0.48)] hover:-translate-y-0.5 dark:hover:shadow-[0_0_22px_rgba(199,243,107,0.4)] christmas:hover:bg-[#74111E] christmas:hover:shadow-[0_16px_30px_-10px_rgba(107,14,26,0.58)]",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input bg-card hover:bg-secondary text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent hover:text-accent-foreground",
        glass: "glass text-foreground hover:bg-card",
        ghost: "hover:bg-secondary text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5",
        sm: "h-8 px-3.5 text-xs",
        lg: "h-12 px-7 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  /** Optional tactile haptic pattern on click. Defaults to `"light"` for primary `hero` buttons. */
  haptic?: HapticPattern | false;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, haptic, onClick, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    const resolvedHaptic: HapticPattern | false =
      haptic !== undefined ? haptic : variant === "hero" ? "light" : false;

    const handleClick: React.MouseEventHandler<HTMLButtonElement> = (event) => {
      if (!disabled && resolvedHaptic) {
        fireHaptic(resolvedHaptic);
      }
      onClick?.(event);
    };

    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled}
        onClick={handleClick}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
