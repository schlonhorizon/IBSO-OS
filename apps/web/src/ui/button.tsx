import { Slot } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export type ButtonVariant = "primary" | "default" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg" | "icon";

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  asChild?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    "bg-orange text-on-orange border-orange hover:border-neon hover:fx-glow active:fx-press active:fx-shadow-none",
  default:
    "bg-surface text-fg border-strong hover:fx-nudge hover:fx-shadow-hard active:translate-0 active:fx-shadow-none",
  ghost:
    "bg-transparent text-fg border-line hover:border-strong hover:fx-nudge hover:fx-shadow-hard active:translate-0 active:fx-shadow-none",
  danger:
    "bg-transparent text-danger border-danger hover:fx-nudge hover:fx-shadow-hard-danger active:translate-0 active:fx-shadow-none",
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: "min-h-9 px-3 py-1.5 text-xs gap-1.5",
  md: "min-h-11 px-4 py-2.5 text-[13px] gap-2",
  lg: "min-h-13 px-6 py-3 text-sm gap-2.5",
  icon: "h-11 w-11 p-0 shrink-0",
};

export function Button({
  variant = "default",
  size = "md",
  asChild = false,
  className,
  type = "button",
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      type={asChild ? undefined : type}
      className={cn(
        "inline-flex max-w-full items-center justify-center border-[length:var(--border)] text-center font-extrabold font-wide uppercase tracking-[0.06em] leading-tight no-underline hover:no-underline select-none fx-transition-fast disabled:opacity-45 disabled:pointer-events-none [&_svg]:shrink-0",
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
