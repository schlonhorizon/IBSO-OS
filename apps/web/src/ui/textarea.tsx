import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";
import { mergeDescribedBy, useFieldContext } from "./field";

export interface TextareaProps extends ComponentPropsWithoutRef<"textarea"> {
  size?: "default" | "short";
}

export function Textarea({
  size = "default",
  className,
  required,
  "aria-describedby": ariaDescribedBy,
  "aria-errormessage": ariaErrorMessage,
  "aria-invalid": ariaInvalid,
  ...props
}: TextareaProps) {
  const field = useFieldContext();

  return (
    <textarea
      required={required ?? (field?.required || undefined)}
      aria-invalid={ariaInvalid ?? (field?.invalid || undefined)}
      aria-describedby={mergeDescribedBy(ariaDescribedBy, field?.describedBy)}
      aria-errormessage={ariaErrorMessage ?? field?.errorId}
      className={cn(
        "w-full resize-y border-[length:var(--border)] border-line bg-input px-3 py-2.5 text-base text-fg placeholder:text-fg-faint fx-transition-fast focus-visible:outline-none focus-visible:border-blue focus-visible:fx-glow-focus aria-[invalid=true]:border-danger aria-[invalid=true]:focus-visible:fx-glow-danger disabled:opacity-45 disabled:cursor-not-allowed",
        size === "short" ? "min-h-20" : "min-h-30",
        className,
      )}
      {...props}
    />
  );
}
