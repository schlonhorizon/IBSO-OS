import { ChevronDown } from "lucide-react";
import { DropdownMenu as RadixDropdownMenu } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export const DropdownMenu = RadixDropdownMenu.Root;
export const DropdownMenuTrigger = RadixDropdownMenu.Trigger;
export const DropdownMenuGroup = RadixDropdownMenu.Group;

export interface NavMenuTriggerProps
  extends ComponentPropsWithoutRef<"button"> {
  active?: boolean;
}

export function NavMenuTrigger({
  active = false,
  className,
  children,
  ...props
}: NavMenuTriggerProps) {
  return (
    <button
      type="button"
      className={cn(
        "group inline-flex h-11 shrink-0 items-center gap-[var(--space-1)] border-[length:var(--border)] px-[var(--space-2)] text-[13px] font-extrabold font-wide uppercase tracking-[0.06em] leading-none text-white fx-transition-fast",
        active
          ? "border-neon fx-glow-active"
          : "border-transparent hover:border-anthracite data-[state=open]:border-anthracite",
        className,
      )}
      {...props}
    >
      <span>{children}</span>
      <ChevronDown
        className="h-4 w-4 text-orange fx-transition-fast group-data-[state=open]:rotate-180"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </button>
  );
}

export function DropdownMenuContent({
  className,
  sideOffset = 8,
  collisionPadding = 8,
  align = "start",
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Content>) {
  return (
    <RadixDropdownMenu.Portal>
      <RadixDropdownMenu.Content
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        align={align}
        className={cn(
          "z-30 min-w-64 max-w-[calc(100vw-var(--space-2))] max-h-[var(--radix-dropdown-menu-content-available-height)] overflow-y-auto border-[length:var(--border-mid)] border-neon bg-surface text-fg fx-glow fx-enter focus:outline-none",
          className,
        )}
        {...props}
      />
    </RadixDropdownMenu.Portal>
  );
}

export interface DropdownMenuItemProps
  extends ComponentPropsWithoutRef<typeof RadixDropdownMenu.Item> {
  active?: boolean;
}

export function DropdownMenuItem({
  active = false,
  className,
  ...props
}: DropdownMenuItemProps) {
  return (
    <RadixDropdownMenu.Item
      className={cn(
        "flex w-full cursor-pointer select-none items-center gap-[var(--space-1)] border-b border-line-soft last:border-b-0 px-[var(--space-2)] py-[var(--space-1)] text-sm font-bold text-fg no-underline outline-none fx-transition-fast hover:no-underline data-[highlighted]:bg-hover data-[highlighted]:text-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
        active && "bg-hover text-accent",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Label>) {
  return (
    <RadixDropdownMenu.Label
      className={cn(
        "px-[var(--space-2)] py-[var(--space-1)] font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-faint",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof RadixDropdownMenu.Separator>) {
  return (
    <RadixDropdownMenu.Separator
      className={cn("h-px bg-line-soft", className)}
      {...props}
    />
  );
}
