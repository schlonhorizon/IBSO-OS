import { coinRules } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { normCreatedEvent } from "../../core/norm-created";
import { Button } from "../../ui";
import { type Account, coinKeys, fetchAccount, noticePollMs } from "./api";

export interface DutyProgress {
  receivedAt: number;
  elapsed: number;
  dailyLimitReached: boolean;
}

export function dutyElapsed(progress: DutyProgress, now: number) {
  const sincePulse = Math.max(0, now - progress.receivedAt);
  return Math.min(
    coinRules.tafelRewardMs,
    progress.elapsed + Math.min(sincePulse, coinRules.visibilityPulseMs),
  );
}

// Der Produktionsbuild kann CSS-Zeiten von Millisekunden in Sekunden umschreiben.
function animationDuration(tokens: CSSStyleDeclaration) {
  const value = tokens.getPropertyValue("--dur-slow").trim();
  return Number.parseFloat(value) * (value.endsWith("ms") ? 1 : 1000);
}

type Booking = NonNullable<Account["statement"]>[number];
const compact = new Intl.NumberFormat("de-DE", {
  notation: "compact",
  compactDisplay: "short",
  maximumFractionDigits: 0,
});
function formatBalance(amount: number) {
  return Math.abs(amount) < 100000
    ? String(amount)
    : compact.format(amount).replaceAll(/\s/g, "");
}

export function BalanceControl({
  slug,
  progress,
  tafelnEnabled,
  visible,
}: {
  slug: string;
  progress: DutyProgress | null;
  tafelnEnabled: boolean;
  visible: boolean;
}) {
  const location = useLocation();
  const account = useQuery({
    queryKey: coinKeys.account(slug),
    queryFn: () => fetchAccount(slug),
    refetchInterval: noticePollMs,
  });
  const lastPath = useRef(location.pathname);
  const { refetch } = account;
  useEffect(() => {
    if (location.pathname !== lastPath.current) {
      lastPath.current = location.pathname;
      void refetch();
    }
  }, [location.pathname, refetch]);

  const lastId = useRef<number | null>(null);
  const [credits, setCredits] = useState<Booking[]>([]);
  useEffect(() => {
    const statement = account.data?.statement;
    if (!statement) return;
    const cursor = lastId.current;
    lastId.current = statement[0]?.id ?? 0;
    if (cursor === null) return;
    const incoming = statement
      .filter((row) => row.id > cursor && row.amount > 0)
      .reverse();
    if (incoming.length) setCredits((previous) => [...previous, ...incoming]);
  }, [account.data]);

  const credit = credits[0];
  useEffect(() => {
    if (!credit || !visible) return;
    const timeout = setTimeout(() => setCredits((rows) => rows.slice(1)), 1500);
    return () => clearTimeout(timeout);
  }, [credit, visible]);

  const [now, setNow] = useState(Date.now);
  const active =
    visible &&
    tafelnEnabled &&
    progress !== null &&
    !progress.dailyLimitReached;
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  const elapsed = active ? dutyElapsed(progress, now) : 0;
  const seconds = Math.ceil((coinRules.tafelRewardMs - elapsed) / 1000);
  const hint = !tafelnEnabled
    ? "Dienstzeit pausiert · Tafeln ausgeschaltet"
    : !visible
      ? "Dienstzeit pausiert · Tab im Hintergrund"
      : progress?.dailyLimitReached
        ? "Tageslimit erreicht"
        : active
          ? `Nächster Dienstzeit-Coin in ${seconds} s`
          : "Dienstzeit wird abgeglichen";
  const balance = account.data?.balance;
  const [counter, setCounter] = useState<number>();
  const lastBalance = useRef(balance);
  const trigger = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLFieldSetElement>(null);
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const popupId = useId();

  const closePopup = useCallback(() => {
    pinned.current = false;
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !wrapper.current?.contains(event.target)
      )
        closePopup();
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (wrapper.current?.contains(document.activeElement))
          trigger.current?.focus();
        closePopup();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open, closePopup]);

  useEffect(() => {
    const onCreated = ({ detail }: WindowEventMap[typeof normCreatedEvent]) => {
      void refetch();
      const button = trigger.current;
      if (
        !button ||
        !detail.origin ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;
      const target = button.getBoundingClientRect();
      const x =
        detail.origin.x + detail.origin.width / 2 - target.x - target.width / 2;
      const y =
        detail.origin.y +
        detail.origin.height / 2 -
        target.y -
        target.height / 2;
      const tokens = getComputedStyle(button);
      const duration = animationDuration(tokens);
      button.querySelectorAll(".coin-flight").forEach((coin, i) => {
        coin.animate(
          [
            { transform: `translate(${x}px, ${y}px)`, opacity: 1 },
            { transform: "translate(0, 0)", opacity: 1 },
          ],
          {
            duration: duration * 2,
            delay: (i * duration) / 3,
            easing: tokens.getPropertyValue("--ease").trim(),
          },
        );
      });
    };
    window.addEventListener(normCreatedEvent, onCreated);
    return () => window.removeEventListener(normCreatedEvent, onCreated);
  }, [refetch]);
  useEffect(() => {
    const from = lastBalance.current;
    lastBalance.current = balance;
    if (
      from === undefined ||
      balance === undefined ||
      balance <= from ||
      !trigger.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setCounter(undefined);
      return;
    }
    const duration = animationDuration(getComputedStyle(trigger.current));
    if (!duration) {
      setCounter(undefined);
      return;
    }
    const difference = balance - from;
    const initial = from;
    setCounter(initial);
    const start = performance.now();
    let frame: number;
    function tick(time: number) {
      const fraction = Math.min(1, Math.max(0, time - start) / duration);
      setCounter(
        fraction === 1
          ? undefined
          : Math.round(initial + difference * fraction),
      );
      if (fraction < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [balance]);

  const label =
    balance === undefined
      ? "Kontostand ausstehend"
      : `Kontostand ${balance} Coins`;
  const duty = account.data?.duty;
  return (
    <fieldset
      aria-label="Münzkonto"
      ref={wrapper}
      className="relative shrink-0"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setOpen(true);
      }}
      onPointerLeave={() => {
        if (
          !pinned.current &&
          !wrapper.current?.contains(document.activeElement)
        )
          setOpen(false);
      }}
      onFocus={() => setOpen(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) closePopup();
      }}
    >
      <Button
        asChild
        size="icon"
        variant="ghost"
        className="relative w-16 flex-col gap-0 font-mono text-xs tracking-normal hover:translate-0 sm:w-20"
      >
        <button
          type="button"
          ref={trigger}
          aria-label={label}
          aria-expanded={open}
          aria-controls={popupId}
          onClick={() => {
            pinned.current = !pinned.current;
            setOpen(pinned.current);
          }}
        >
          <Coins aria-hidden="true" className="size-3 text-neon" />
          <span aria-hidden="true">
            {balance === undefined ? "–" : formatBalance(counter ?? balance)}
          </span>
          <progress
            aria-label="Dienstzeit bis zum nächsten Coin"
            className="sr-only"
            value={elapsed}
            max={coinRules.tafelRewardMs}
          />
          <svg
            aria-hidden="true"
            className="coin-duty"
            viewBox="0 0 100 50"
            preserveAspectRatio="none"
          >
            <rect
              x="1"
              y="1"
              width="98"
              height="48"
              pathLength="100"
              strokeDasharray={`${(100 * elapsed) / coinRules.tafelRewardMs} 100`}
            />
          </svg>
          {[0, 1, 2].map((i) => (
            <Coins key={i} aria-hidden="true" className="coin-flight" />
          ))}
          {credit && visible && (
            <span key={credit.id} className="coin-credit" role="status">
              +{credit.amount}
            </span>
          )}
        </button>
      </Button>
      {open && (
        <section
          id={popupId}
          aria-label="Dienstzeit"
          className="coin-duty-popup"
        >
          <p className="font-bold">Durch Anwesenheit verdient</p>
          <dl className="grid grid-cols-[1fr_auto] gap-x-2">
            <dt>Diese Sitzung</dt>
            <dd>{duty?.session ?? "–"}</dd>
            <dt>Gesamt</dt>
            <dd>{duty?.total ?? "–"}</dd>
            <dt>Tageslimit</dt>
            <dd>
              {duty?.today ?? "–"} / {coinRules.tafelDailyLimit}
            </dd>
          </dl>
          <p>{hint}</p>
          <Link to={`/profil/${slug}#muenzkonto`} onClick={closePopup}>
            Zum Münzkonto
          </Link>
        </section>
      )}
    </fieldset>
  );
}
