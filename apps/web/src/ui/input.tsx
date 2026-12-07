import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export interface InputProps extends ComponentPropsWithoutRef<"input"> {
  mono?: boolean;
}

export function Input({ mono = false, className, ...props }: InputProps) {
  return (
    <input
      className={cn(
        "w-full border-[length:var(--border)] border-line bg-input px-3 py-2.5 text-base text-fg placeholder:text-fg-faint fx-transition-fast focus-visible:outline-none focus-visible:border-blue focus-visible:fx-glow-focus aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:fx-glow-danger disabled:opacity-45 disabled:cursor-not-allowed",
        mono && "font-mono",
        className,
      )}
      {...props}
    />
  );
}
