import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export const Dialog = RadixDialog.Root;
export const DialogTrigger = RadixDialog.Trigger;
export const DialogClose = RadixDialog.Close;

export interface DialogContentProps
  extends ComponentPropsWithoutRef<typeof RadixDialog.Content> {
  size?: "md" | "lg" | "xl";
  mobileFullscreen?: boolean;
}

const dialogSizeClasses: Record<
  NonNullable<DialogContentProps["size"]>,
  string
> = {
  md: "max-w-[var(--dialog-width-md)]",
  lg: "max-w-[var(--dialog-width-lg)]",
  xl: "max-w-[var(--launcher-width)]",
};

const dialogDesktopSizeClasses: Record<
  NonNullable<DialogContentProps["size"]>,
  string
> = {
  md: "md:max-w-[var(--dialog-width-md)]",
  lg: "md:max-w-[var(--dialog-width-lg)]",
  xl: "md:max-w-[var(--launcher-width)]",
};

export function DialogContent({
  size = "md",
  mobileFullscreen = false,
  className,
  children,
  ...props
}: DialogContentProps) {
  return (
    <RadixDialog.Portal>
      <RadixDialog.Overlay className="fixed inset-0 z-50 bg-overlay fx-fade" />
      <div
        className={cn(
          "pointer-events-none fixed inset-0 z-50 flex items-center justify-center",
          mobileFullscreen ? "p-0 md:p-[var(--space-2)]" : "p-[var(--space-2)]",
        )}
      >
        <RadixDialog.Content
          className={cn(
            "pointer-events-auto relative w-full overflow-y-auto border-neon bg-surface text-fg fx-glow fx-enter focus:outline-none",
            mobileFullscreen
              ? cn(
                  "flex h-dvh max-h-dvh max-w-none flex-col border-0 p-[var(--space-2)] md:block md:h-auto md:max-h-[88vh] md:border-[length:var(--border-mid)] md:p-[var(--space-3)]",
                  dialogDesktopSizeClasses[size],
                )
              : cn(
                  "max-h-[88vh] border-[length:var(--border-mid)] p-[var(--space-3)]",
                  dialogSizeClasses[size],
                ),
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
