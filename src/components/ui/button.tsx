import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Button language from the design: 9px radius, 12px semibold label, plum fill.
 *
 * Variants map onto the design's classes:
 *   default → .primary / .send   outline → .ghost / .tool
 *   ghost   → .act               subtle  → muted fill
 *   play    → .play (pill with the sheen, for the trace transport)
 *
 * Colours are theme tokens only; `subtle` previously carried a literal hex
 * that stayed light under the Midnight palette.
 */
const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[9px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary-hover",
        outline: "border border-border bg-surface text-muted-foreground hover:bg-muted hover:text-foreground",
        ghost: "text-foreground hover:bg-muted",
        subtle: "bg-muted text-foreground hover:bg-subtle-hover",
        // The sheen is decorative and sits in ::after, so it never intercepts
        // clicks; animate-gloss is disabled under prefers-reduced-motion.
        //
        // The stops are white/0 rather than `transparent` on purpose. The CSS
        // keyword `transparent` is rgba(0,0,0,0) — black with zero alpha — and
        // Tailwind v4 interpolates gradients `in oklab`, so transparent -> white
        // -> transparent travels through the black hiding in those endpoints and
        // paints a dark wedge instead of a highlight. white/0 keeps the hue
        // constant and varies only alpha.
        //
        // shrink-0 because the button sits in a flex row with a growing progress
        // track, and overflow-hidden (needed to clip the sheen) would otherwise
        // crop its own label rather than let it overflow.
        play:
          "relative shrink-0 overflow-hidden rounded-full bg-primary text-primary-foreground shadow-[0_5px_14px_color-mix(in_srgb,var(--plum)_24%,transparent)] hover:bg-primary-hover " +
          "after:pointer-events-none after:absolute after:-inset-y-[60%] after:-left-[40%] after:w-[32%] after:rotate-[24deg] after:animate-gloss after:bg-gradient-to-r after:from-white/0 after:via-white/45 after:to-white/0 after:content-['']",
      },
      size: {
        default: "h-9 px-4 text-[12.5px]",
        sm: "h-8 px-3 text-[11.5px]",
        lg: "h-11 px-6 text-[14px]",
        icon: "h-8 w-8",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
