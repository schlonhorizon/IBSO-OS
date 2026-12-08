import { coinRules } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { Coins } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { Button } from "../../ui";
import { type Account, coinKeys, fetchAccount } from "./api";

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
    refetchInterval: 60_000,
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
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    const from = lastBalance.current;
    lastBalance.current = balance;
    if (
      from === undefined ||
      balance === undefined ||
      balance <= from ||
      !link.current ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setCounter(undefined);
      return;
    }
    const duration = Number.parseFloat(
      getComputedStyle(link.current).getPropertyValue("--dur-slow"),
    );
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
  return (
    <Button
      asChild
      size="icon"
      variant="ghost"
      className="relative w-16 flex-col gap-0 font-mono text-xs tracking-normal hover:translate-0 sm:w-20"
    >
      <Link
        ref={link}
        to={`/profil/${slug}#muenzkonto`}
        title={`${label} · ${hint}`}
        aria-label={`${label} · Zum Münzkonto. ${hint}`}
      >
        <Coins aria-hidden="true" className="size-3 text-neon" />
        <span aria-hidden="true">
          {balance === undefined ? "–" : formatBalance(counter ?? balance)}
        </span>
        <progress
          aria-label="Dienstzeit bis zum nächsten Coin"
          className="coin-duty"
          value={elapsed}
          max={coinRules.tafelRewardMs}
        />
        {credit && visible && (
          <span key={credit.id} className="coin-credit" role="status">
            +{credit.amount}
          </span>
        )}
      </Link>
    </Button>
  );
}
