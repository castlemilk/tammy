import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "../../lib/utils";

// Source: ui.shadcn.com/r/styles/new-york-v4/button.json; audited with shadcn@4.13.1.
const buttonVariants = cva(
  "focus-ring inline-flex min-h-11 max-w-full shrink-0 items-center justify-center gap-2 rounded-[4px] px-4 text-sm font-semibold outline-none transition-colors active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "tm-key border border-[var(--signal-edge)] bg-[var(--signal)] text-[var(--on-signal)]",
        outline:
          "hover-border-strong border border-border bg-surface text-foreground hover:bg-muted",
        ghost: "text-foreground hover:bg-muted",
        current: "bg-primary text-primary-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export function Button({
  asChild = false,
  className,
  variant,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Component = asChild ? Slot : "button";

  return (
    <Component
      className={cn(buttonVariants({ variant }), className)}
      data-slot="button"
      {...props}
    />
  );
}
