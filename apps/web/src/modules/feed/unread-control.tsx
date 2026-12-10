import { formatFeedUnreadBadge } from "@ibso/shared";
import { useEffect } from "react";
import { NavLink, useLocation } from "react-router";
import { cn, FeedLogo } from "../../ui";
import { useFeedUnreadQuery, useMarkFeedReadMutation } from "./api";

/** Feed-Eintrag rechts im Kopf mit Zähler für ungelesene Beiträge anderer Profile. */
export function FeedHeaderControl() {
  const location = useLocation();
  const unread = useFeedUnreadQuery();
  const markRead = useMarkFeedReadMutation();
  const onFeed =
    location.pathname === "/feed" || location.pathname.startsWith("/feed/");
  const count = unread.data?.count ?? 0;
  const { mutate } = markRead;

  // Öffnen des Feeds setzt den Lesestand; neue Beiträge während der Ansicht ebenso.
  useEffect(() => {
    if (onFeed && count > 0) {
      mutate();
    }
  }, [onFeed, count, mutate]);

  const badge = onFeed ? null : formatFeedUnreadBadge(count);
  const label = badge
    ? `Feed, ${count} ungelesene ${count === 1 ? "Beitrag" : "Beiträge"}`
    : "Feed";

  return (
    <NavLink
      to="/feed"
      aria-label={label}
      title="Feed"
      className={({ isActive }) =>
        cn(
          "group relative inline-flex h-11 w-8 shrink-0 items-center justify-center border-[length:var(--border)] text-white sm:w-11 no-underline hover:no-underline fx-transition-fast",
          isActive
            ? "border-neon fx-glow-active"
            : "border-anthracite hover:border-neon hover:fx-glow-soft",
        )
      }
    >
      <FeedLogo className="h-5 w-5" />
      {badge && (
        <span
          data-feed-unread=""
          className="absolute -top-1 -right-1 inline-flex h-5 min-w-5 items-center justify-center border-[length:var(--border)] border-neon bg-orange px-1 font-mono text-[11px] font-black leading-none text-on-orange"
        >
          {badge}
        </span>
      )}
    </NavLink>
  );
}
