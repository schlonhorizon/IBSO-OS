import { Tabs as TabsPrimitive } from "radix-ui";
import type { ComponentPropsWithoutRef } from "react";
import { cn } from "./cn";

export const Tabs = TabsPrimitive.Root;

export function TabsList({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      className={cn(
        "flex w-full flex-wrap items-stretch gap-[var(--border)] border-[length:var(--border)] border-line bg-line",
        className,
      )}
      {...props}
    />
  );
}

export function TabsTrigger({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        "min-w-0 flex-1 basis-[8.5rem] cursor-pointer wrap-anywhere bg-surface px-3 py-2.5 text-center text-xs font-extrabold font-wide uppercase tracking-[0.06em] text-fg-dim fx-transition-fast hover:bg-hover hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue focus-visible:ring-inset data-[state=active]:bg-strong data-[state=active]:text-bg data-[state=active]:shadow-[inset_0_-3px_0_0_var(--orange)] data-[state=active]:hover:bg-strong data-[state=active]:hover:text-bg disabled:pointer-events-none disabled:opacity-45 sm:px-4",
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cn(
        "mt-[var(--space-4)] min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue",
        className,
      )}
      {...props}
    />
  );
}
