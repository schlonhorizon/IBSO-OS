import { Popover as RadixPopover } from "radix-ui";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "../ui";
import {
  formatMainframeDetail,
  formatMainframeStatus,
  MAINFRAME_NODE,
  type MainframeState,
  useMainframeStatus,
} from "./mainframe";

const HOVER_CLOSE_DELAY_MS = 150;

function readSpaceTokenPx(token: `--space-${number}`): number {
  if (typeof document === "undefined") {
    return 0;
  }
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : 0;
}

export interface MainframeStatusProps {
  overrideState?: MainframeState;
  className?: string;
}

function MainframeCircle({ status }: { status: MainframeState["status"] }) {
  if (status === "disconnected") {
    return (
      <svg
        viewBox="0 0 20 20"
        aria-hidden="true"
        className="h-4 w-4 shrink-0 text-danger"
      >
        <circle
          cx="10"
          cy="10"
          r="7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeDasharray="5 4"
        />
        <path
          d="M7.2 7.2l5.6 5.6M12.8 7.2l-5.6 5.6"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="square"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 20 20"
      aria-hidden="true"
      className={cn(
        "h-4 w-4 shrink-0 fx-spin",
        status === "connected" ? "text-success" : "text-orange",
      )}
    >
      <circle
        cx="10"
        cy="10"
        r="7"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.22"
        strokeWidth="2.2"
      />
      <circle
        cx="10"
        cy="10"
        r="7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeDasharray="30 14"
      />
      <circle cx="17" cy="10" r="2" fill="currentColor" />
    </svg>
  );
}

export function MainframeStatus({
  overrideState,
  className,
}: MainframeStatusProps) {
  const live = useMainframeStatus(
    undefined,
    undefined,
    overrideState === undefined,
  );
  const state = overrideState ?? live.state;
  const detail = formatMainframeDetail(state);
  const fullStatus = formatMainframeStatus(state);

  const [open, setOpen] = useState(false);
  const [popoverSpacing, setPopoverSpacing] = useState({
    sideOffset: 0,
    collisionPadding: 0,
  });
  const pinnedRef = useRef(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverId = useId();

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearCloseTimer, [clearCloseTimer]);

  useEffect(() => {
    const next = {
      sideOffset: readSpaceTokenPx("--space-1"),
      collisionPadding: readSpaceTokenPx("--space-2"),
    };
    setPopoverSpacing((prev) =>
      prev.sideOffset === next.sideOffset &&
      prev.collisionPadding === next.collisionPadding
        ? prev
        : next,
    );
  }, []);

  const isConnected = state.status === "connected";
  const isDisconnected = state.status === "disconnected";

  const frameClass = isDisconnected
    ? "border-danger fx-glow-danger"
    : isConnected
      ? "border-line"
      : "border-orange";

  function handleOpenChange(next: boolean) {
    if (!next) {
      clearCloseTimer();
      pinnedRef.current = false;
      setOpen(false);
    }
  }

  function handleToggle() {
    clearCloseTimer();
    if (pinnedRef.current) {
      pinnedRef.current = false;
      setOpen(false);
    } else {
      pinnedRef.current = true;
      setOpen(true);
    }
  }

  function handlePointerEnter(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse") {
      clearCloseTimer();
      if (!pinnedRef.current) {
        setOpen(true);
      }
    }
  }

  function handlePointerLeave(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === "mouse" && !pinnedRef.current) {
      clearCloseTimer();
      closeTimerRef.current = setTimeout(() => {
        closeTimerRef.current = null;
        if (!pinnedRef.current) {
          setOpen(false);
        }
      }, HOVER_CLOSE_DELAY_MS);
    }
  }

  return (
    <RadixPopover.Root open={open} onOpenChange={handleOpenChange}>
      <RadixPopover.Anchor asChild>
        <aside
          aria-label="Mainframe-Verbindung"
          data-theme="dark"
          className={cn(
            "relative flex h-[var(--mainframe-height-compact)] w-[var(--mainframe-width-compact)] shrink-0 items-center justify-center gap-1.5 border-[length:var(--border-mid)] bg-black px-2 text-white lg:h-[var(--mainframe-height)] lg:w-[var(--mainframe-width)] lg:justify-start lg:gap-2.5 lg:px-3",
            frameClass,
            className,
          )}
        >
          <MainframeCircle status={state.status} />

          <span
            aria-hidden="true"
            className={cn(
              "whitespace-nowrap font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.06em] tabular-nums lg:hidden",
              isDisconnected ? "text-danger" : "text-white",
            )}
          >
            {MAINFRAME_NODE}
          </span>

          <output
            aria-live="polite"
            className={cn(
              "sr-only font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.06em] tabular-nums lg:not-sr-only lg:flex lg:min-w-0 lg:items-center",
              isDisconnected ? "text-danger" : "text-white",
            )}
          >
            <span className="whitespace-nowrap">
              MAINFRAME {MAINFRAME_NODE}
            </span>
            <span className="px-1.5">·</span>
            <span className="whitespace-nowrap">{detail}</span>
          </output>

          <button
            ref={triggerRef}
            type="button"
            title={fullStatus}
            aria-label={fullStatus}
            aria-expanded={open}
            aria-controls={open ? popoverId : undefined}
            onClick={handleToggle}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
            className="absolute inset-0 bg-transparent lg:hidden"
          />
        </aside>
      </RadixPopover.Anchor>

      <RadixPopover.Portal>
        <RadixPopover.Content
          id={popoverId}
          aria-label="Mainframe-Status"
          side="bottom"
          align="end"
          sideOffset={popoverSpacing.sideOffset}
          collisionPadding={popoverSpacing.collisionPadding}
          data-theme="dark"
          onOpenAutoFocus={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => {
            if (triggerRef.current?.contains(event.target as Node)) {
              event.preventDefault();
            }
          }}
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          className={cn(
            "z-50 max-w-[calc(100vw-var(--space-4))] border-[length:var(--border-mid)] bg-black px-3 py-2 font-mono text-[11px] font-bold uppercase leading-snug tracking-[0.06em] tabular-nums fx-shadow-hard fx-enter lg:hidden",
            frameClass,
            isDisconnected ? "text-danger" : "text-white",
          )}
        >
          <div className="flex items-center gap-2">
            <MainframeCircle status={state.status} />
            <span>{fullStatus}</span>
          </div>
        </RadixPopover.Content>
      </RadixPopover.Portal>
    </RadixPopover.Root>
  );
}
