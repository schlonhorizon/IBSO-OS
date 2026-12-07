import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export interface DialogContentProps
  extends ComponentPropsWithoutRef<typeof RadixDialog.Content> {
  size?: "md" | "lg";
}

export function DialogContent({
  size = "md",
  className,
  children,
  ...props
}: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-overlay fx-fade" />
      <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-[var(--space-2)]">
        <RadixDialog.Content
          className={cn(
            "pointer-events-auto relative max-h-[88vh] w-full overflow-y-auto border-[length:var(--border-mid)] border-neon bg-surface p-6 text-fg fx-glow fx-enter focus:outline-none",
            size === "lg"
              ? "max-w-[var(--dialog-width-lg)]"
              : "max-w-[var(--dialog-width-md)]",
            className,
          )}
          {...props}
        >
          {children}
          <RadixDialog.Close
            aria-label="Dialog schließen"
            className="absolute top-3 right-3 inline-flex h-11 w-11 items-center justify-center border-[length:var(--border-mid)] border-line bg-transparent text-fg-dim fx-transition-fast hover:border-neon hover:text-fg"
          >
            <X className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
          </RadixDialog.Close>
        </RadixDialog.Content>
      </div>
    </RadixDialog.Portal>
  );
}

export function DialogHeader({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn("mb-5 pr-12 flex flex-col gap-1.5", className)}
      {...props}
    />
  );
}

export function DialogTitle({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Title>) {
  return (
    <RadixDialog.Title
      className={cn(
        "wrap-anywhere text-2xl font-black font-wider uppercase leading-tight text-fg",
        className,
      )}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDialog.Description>) {
  return (
    <RadixDialog.Description
      className={cn("text-sm text-fg-dim", className)}
      {...props}
    />
  );
}

export function DialogFooter({
  className,
  ...props
}: ComponentPropsWithoutRef<"div">) {
  return (
    <div
      className={cn(
        "mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-line-soft pt-4",
        className,
      )}
      {...props}
    />
  );
}
