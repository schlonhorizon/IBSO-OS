import { Avatar as RadixAvatar } from "radix-ui";
import { cn } from "./cn";

export type AvatarSize = "xs" | "sm" | "md" | "lg" | "xl";

export interface AvatarProps {
  src?: string | null;
  alt: string;
  fallback?: string;
  size?: AvatarSize;
  highlight?: boolean;
  className?: string;
}

const sizeClasses: Record<AvatarSize, string> = {
  xs: "h-6 w-6 text-[10px]",
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-24 w-24 text-2xl",
};

function deriveInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return "IB";
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({
  src,
  alt,
  fallback,
  size = "md",
  highlight = false,
  className,
}: AvatarProps) {
  return (
    <RadixAvatar.Root
      data-slot="avatar"
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden border-[length:var(--border-mid)] bg-surface-2",
        highlight ? "border-neon fx-glow-soft" : "border-line",
        sizeClasses[size],
        className,
      )}
    >
      {src && (
        <RadixAvatar.Image
          src={src}
          alt={alt}
          className="h-full w-full object-cover"
        />
      )}
      <RadixAvatar.Fallback
        delayMs={src ? 200 : 0}
        className="flex h-full w-full items-center justify-center bg-surface-2 font-mono font-bold uppercase text-fg"
      >
        {fallback ?? deriveInitials(alt)}
      </RadixAvatar.Fallback>
    </RadixAvatar.Root>
  );
}
