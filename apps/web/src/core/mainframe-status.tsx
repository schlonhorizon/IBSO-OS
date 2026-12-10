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
  formatMainframeStatus,
  MAINFRAME_LONGEST_STATUS,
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

function mainframeFrameClass(status: MainframeState["status"]): string {
  return status === "disconnected"
    ? "border-danger fx-glow-danger"
    : status === "connected"
      ? "border-line"
      : "border-orange";
}

/**
 * Mainframe-Anzeige als ausgeschriebene Zeile für Inhaltsseiten (Hub). Gleiche
 * Zustände, Texte und Farben wie `MainframeStatus`, aber ohne Landmark: Die
 * Kopfleiste behält die eine Anzeige „Mainframe-Verbindung“.
 */
export function MainframeStatusLine({
  overrideState,
  className,
}: MainframeStatusProps) {
  const live = useMainframeStatus(
    undefined,
    undefined,
    overrideState === undefined,
  );
  const state = overrideState ?? live.state;

  return (
    <div
      data-theme="dark"
      data-slot="mainframe-line"
      className={cn(
        "flex max-w-full min-w-0 items-center gap-2.5 border-[length:var(--border-mid)] bg-black px-3 py-2 font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.06em] tabular-nums",
        mainframeFrameClass(state.status),
        className,
      )}
    >
      <MainframeCircle status={state.status} />
      <output
        aria-live="polite"
        className={cn(
          "min-w-0 wrap-anywhere",
          state.status === "disconnected" ? "text-danger" : "text-white",
        )}
      >
        {formatMainframeStatus(state)}
      </output>
    </div>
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
  const fullStatus = formatMainframeStatus(state);
  const hasLongLatency =
    state.status === "connected" && state.latencyMs >= 10_000;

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

  const isDisconnected = state.status === "disconnected";

  const frameClass = mainframeFrameClass(state.status);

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
            "relative flex h-[var(--mainframe-height-compact)] w-[var(--mainframe-width-compact)] shrink-0 items-center justify-center border-[length:var(--border-mid)] bg-black text-white lg:h-[var(--mainframe-height)] lg:w-auto lg:justify-start lg:gap-2.5 lg:px-3",
            frameClass,
            className,
          )}
        >
          <MainframeCircle status={state.status} />

          <span
            data-sizer={MAINFRAME_LONGEST_STATUS}
            className="sr-only font-mono text-[11px] font-bold uppercase leading-tight tracking-[0.06em] tabular-nums lg:not-sr-only lg:inline-grid lg:items-center lg:after:col-start-1 lg:after:row-start-1 lg:after:h-0 lg:after:overflow-hidden lg:after:whitespace-nowrap lg:after:invisible lg:after:pointer-events-none lg:after:select-none lg:after:content-[attr(data-sizer)]"
          >
            <output
              aria-live="polite"
              title={hasLongLatency ? fullStatus : undefined}
              className={cn(
                "col-start-1 row-start-1 whitespace-nowrap",
                isDisconnected ? "text-danger" : "text-white",
              )}
            >
              {hasLongLatency ? (
                <>
                  <span className="sr-only">{fullStatus}</span>
                  <span aria-hidden="true">
                    MAINFRAME {MAINFRAME_NODE} · VERBUNDEN · ≥10 s
                  </span>
                </>
              ) : (
                fullStatus
              )}
            </output>
          </span>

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
