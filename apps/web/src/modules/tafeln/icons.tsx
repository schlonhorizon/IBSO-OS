import type { TafelCustomIcon } from "@ibso/shared";
import {
  Bell,
  Crown,
  Flame,
  Megaphone,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Wrench,
  Zap,
} from "lucide-react";

export function CustomTafelSymbol({
  icon,
  className,
}: {
  icon: TafelCustomIcon;
  className?: string;
}) {
  switch (icon) {
    case "megaphone":
      return (
        <Megaphone
          className={className}
          strokeWidth={2.25}
          aria-hidden="true"
        />
      );
    case "star":
      return (
        <Star className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "trophy":
      return (
        <Trophy className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "zap":
      return (
        <Zap className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "wrench":
      return (
        <Wrench className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "flame":
      return (
        <Flame className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "rocket":
      return (
        <Rocket className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "crown":
      return (
        <Crown className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "bell":
      return (
        <Bell className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "sparkles":
      return (
        <Sparkles className={className} strokeWidth={2.25} aria-hidden="true" />
      );
    case "shield":
      return (
        <ShieldCheck
          className={className}
          strokeWidth={2.25}
          aria-hidden="true"
        />
      );
    case "none":
      return null;
  }
}

export function TruckPictogram() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M1 6h13v10H1zM14.5 9h4.5l4 4v3h-8.5z" />
      <circle cx="5.5" cy="18" r="2.6" />
      <circle cx="18" cy="18" r="2.6" />
    </svg>
  );
}

export function ThumbPictogram() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M2 10h4v11H2zM8 21V10l4-8c1.7 0 3 1.3 3 3v3h5.5c1.2 0 2.1 1.1 1.9 2.3l-1.6 8.5c-.2.7-.8 1.2-1.5 1.2z" />
    </svg>
  );
}

export function StarPictogram() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z" />
    </svg>
  );
}

export function JugPictogram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 1.5h6v3H9z" fill="var(--tafel-ico-jug-cap)" />
      <path
        d="M6 6.5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2v13c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2z"
        fill="var(--tafel-ico-jug-body)"
      />
      <path d="M6 11h12v2H6z" fill="var(--tafel-ico-jug-band)" />
    </svg>
  );
}

export function CubePictogram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2l9 5-9 5-9-5z" fill="var(--tafel-ico-cube-top)" />
      <path d="M3 7l9 5v10l-9-5z" fill="var(--tafel-ico-cube-left)" />
      <path d="M21 7l-9 5v10l9-5z" fill="var(--tafel-ico-cube-right)" />
    </svg>
  );
}

export function HollyPictogram() {
  return (
    <svg viewBox="0 0 30 24" aria-hidden="true">
      <ellipse
        cx="9"
        cy="9"
        rx="8"
        ry="3.6"
        transform="rotate(-28 9 9)"
        fill="var(--tafel-ico-holly-leaf-dark)"
      />
      <ellipse
        cx="21"
        cy="9"
        rx="8"
        ry="3.6"
        transform="rotate(28 21 9)"
        fill="var(--tafel-ico-holly-leaf-light)"
      />
      <circle cx="12.5" cy="15" r="3" fill="var(--tafel-ico-holly-berry-a)" />
      <circle cx="17.5" cy="15" r="3" fill="var(--tafel-ico-holly-berry-b)" />
      <circle cx="15" cy="19" r="3" fill="var(--tafel-ico-holly-berry-c)" />
    </svg>
  );
}

export function RadiationPictogram() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 3.34A10 10 0 0 1 17 3.34L13.75 8.97A3.5 3.5 0 0 0 10.25 8.97Z" />
      <path d="M22 12A10 10 0 0 1 17 20.66L13.75 15.03A3.5 3.5 0 0 0 15.5 12Z" />
      <path d="M7 20.66A10 10 0 0 1 2 12L8.5 12A3.5 3.5 0 0 0 10.25 15.03Z" />
      <circle cx="12" cy="12" r="2.2" />
    </svg>
  );
}

export function BeltPictogram() {
  return (
    <svg
      viewBox="0 0 64 40"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <path d="M2 34h10c6 0 6-10 12-10s6 12 12 12 4-22 10-22 6 16 10 16" />
      <path d="M2 8h12c5 0 5 14 11 14S31 4 38 4s5 18 12 18h12" />
      <path d="M14 20c4-8 10 8 16 0s10 10 16 2" />
    </svg>
  );
}

export function AlertPictogram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2L23 21H1z" fill="var(--tafel-ink-light)" />
      <path d="M11 9h2v6h-2zM11 17h2v2h-2z" fill="var(--tafel-bg-alert)" />
    </svg>
  );
}

export function StampPictogram() {
  return (
    <svg viewBox="0 0 120 120" aria-hidden="true">
      <g
        transform="rotate(-14 60 60)"
        fill="none"
        stroke="var(--tafel-ink-stamp-kicker)"
      >
        <circle cx="60" cy="60" r="54" strokeWidth="5" />
        <circle cx="60" cy="60" r="44" strokeWidth="2" />
        <path d="M14 52h92M14 70h92" strokeWidth="2" />
        <text
          x="60"
          y="66"
          textAnchor="middle"
          fill="var(--tafel-ink-stamp-kicker)"
          stroke="none"
          fontFamily="var(--tafel-font)"
          fontWeight="900"
          fontSize="16"
          letterSpacing="0.5"
        >
          GEPRÜFT
        </text>
        <text
          x="60"
          y="38"
          textAnchor="middle"
          fill="var(--tafel-ink-stamp-kicker)"
          stroke="none"
          fontFamily="var(--tafel-font)"
          fontWeight="700"
          fontSize="11"
          letterSpacing="3"
        >
          IBSO
        </text>
        <text
          x="60"
          y="84"
          textAnchor="middle"
          fill="var(--tafel-ink-stamp-kicker)"
          stroke="none"
          fontFamily="var(--tafel-font)"
          fontWeight="700"
          fontSize="7.5"
          letterSpacing="1"
        >
          NORMGERECHT
        </text>
      </g>
    </svg>
  );
}

export function ClockPictogram() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="square"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      <path d="M12 6v6l4 3" />
    </svg>
  );
}

export function SteelPictogram() {
  return (
    <svg viewBox="0 0 60 48" aria-hidden="true">
      <path
        d="M4 30 L30 42 L56 30 L56 34 L30 46 L4 34 Z"
        fill="var(--tafel-ico-steel-base)"
      />
      <path d="M4 18 L30 6 L56 18 L30 30 Z" fill="var(--tafel-ico-steel-top)" />
      <path
        d="M4 18 L30 30 L30 42 L4 30 Z"
        fill="var(--tafel-ico-steel-left)"
      />
      <path
        d="M30 30 L56 18 L56 30 L30 42 Z"
        fill="var(--tafel-ico-steel-right)"
      />
      <path
        d="M12 16 L38 28 M20 12 L46 24 M28 8 L54 20"
        stroke="var(--tafel-ico-steel-accent)"
        strokeWidth="2.4"
      />
    </svg>
  );
}

export function WarnZapPictogram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 3L63 59H1z" fill="var(--tafel-ink-dark)" />
      <path d="M32 11L55 53H9z" fill="var(--tafel-bg-warn)" />
      <path d="M36 20L24 38h8l-3 12 13-20h-8z" fill="var(--tafel-ink-dark)" />
    </svg>
  );
}

export function SunPictogram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <g className="tafel__sun-rays" fill="var(--tafel-ink-light)">
        <path d="M30 1h4v12h-4zM30 51h4v12h-4zM1 30h12v4H1zM51 30h12v4H51z" />
        <path d="M9.5 6.7l2.8-2.8 8.5 8.5-2.8 2.8zM43.2 40.4l2.8-2.8 8.5 8.5-2.8 2.8zM6.7 54.5l-2.8-2.8 8.5-8.5 2.8 2.8zM40.4 20.8l-2.8-2.8 8.5-8.5 2.8 2.8z" />
      </g>
      <circle cx="32" cy="32" r="13" fill="var(--tafel-ink-sunny-core)" />
    </svg>
  );
}

export function QuestionPictogram() {
  return (
    <svg viewBox="0 0 40 60" aria-hidden="true">
      <path
        d="M4 4h32v28H24v8h-8V24h12v-8H12v8H4zM16 46h8v10h-8z"
        fill="currentColor"
      />
    </svg>
  );
}

export function ArrowPictogram() {
  return (
    <svg viewBox="0 0 80 40" aria-hidden="true">
      <path d="M0 14h50V2l30 18-30 18V26H0z" fill="currentColor" />
    </svg>
  );
}

export function ForbidElevatorPictogram() {
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <rect
        x="30"
        y="24"
        width="40"
        height="52"
        fill="none"
        stroke="var(--tafel-ink-dark)"
        strokeWidth="6"
      />
      <path d="M50 32l9 11h-18zM50 68l-9-11h18z" fill="var(--tafel-ink-dark)" />
      <circle
        cx="50"
        cy="50"
        r="43"
        fill="none"
        stroke="var(--tafel-ink-forbid)"
        strokeWidth="9"
      />
      <path d="M20 80L80 20" stroke="var(--tafel-ink-forbid)" strokeWidth="9" />
    </svg>
  );
}

export function CheckStampPictogram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M4 4h56v56H4zM10 10v44h44V10z"
        fill="currentColor"
        fillRule="evenodd"
      />
      <path d="M15 33l8-8 7 7 15-17 8 8-23 26z" fill="currentColor" />
    </svg>
  );
}

export function CookiePictogram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M6 6h34v10h10v10h10v32H6z"
        fill="var(--tafel-ico-cookie-body)"
        stroke="var(--tafel-ico-cookie-chip)"
        strokeWidth="3"
        strokeLinejoin="miter"
      />
      <path
        d="M16 18h8v8h-8zM30 30h8v8h-8zM14 42h8v8h-8zM44 42h8v8h-8zM28 16h6v6h-6z"
        fill="var(--tafel-ico-cookie-chip)"
      />
    </svg>
  );
}

export function CoinPictogram() {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path
        d="M20 3h24l17 17v24L44 61H20L3 44V20z"
        fill="var(--tafel-ico-coin-face)"
        stroke="var(--tafel-ico-coin-edge)"
        strokeWidth="4"
        strokeLinejoin="miter"
      />
      <path
        d="M20 20h24v24H20z"
        fill="none"
        stroke="var(--tafel-ico-coin-edge)"
        strokeWidth="4"
      />
      <path d="M29 26h6v12h-6z" fill="var(--tafel-ico-coin-edge)" />
    </svg>
  );
}
