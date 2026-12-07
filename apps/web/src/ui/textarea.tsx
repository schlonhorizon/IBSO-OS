import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export interface TextareaProps extends ComponentPropsWithoutRef<"textarea"> {
  size?: "default" | "short";
}

export function Textarea({
  size = "default",
  className,
  ...props
}: TextareaProps) {
  return (
    <textarea
      className={cn(
        "w-full resize-y border-[length:var(--border)] border-line bg-input px-3 py-2.5 text-base text-fg placeholder:text-fg-faint fx-transition-fast focus-visible:outline-none focus-visible:border-blue focus-visible:fx-glow-focus aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:fx-glow-danger disabled:opacity-45 disabled:cursor-not-allowed",
        size === "short" ? "min-h-20" : "min-h-30",
        className,
      )}
      {...props}
    />
  );
}
