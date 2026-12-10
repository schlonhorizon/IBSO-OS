import type { SessionProfile } from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShoppingBag, Trophy } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import {
  Badge,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  StatGrid,
  StatItem,
} from "../../ui";
import { coinKeys, fetchAccount, fetchBoard, noticePollMs } from "./api";
import { sortRanking } from "./board";

function useOwnAccount() {
  const slug =
    useQueryClient().getQueryData<SessionProfile>(sessionQueryKey)?.slug;
  return {
    slug,
    account: useQuery({
      queryKey: coinKeys.account(slug ?? ""),
      queryFn: () => fetchAccount(slug ?? ""),
      enabled: slug !== undefined,
      refetchInterval: noticePollMs,
    }),
  };
}

/** Kennzahl der Coins-Kachel: eigener Kontostand (gleiche Quelle wie die Kopfleiste). */
export function CoinsTileMetric() {
  const { account } = useOwnAccount();
  if (account.isError) return <span>Kennzahl nicht verfügbar</span>;
  if (!account.data) return <span>Wird geladen …</span>;
  return <span>{account.data.balance} Coins</span>;
}

/** Hub-Widget: eigener Kontostand und Mini-Rangliste nach verdienten Coins. */
export function CoinsHubWidget() {
  const { slug, account } = useOwnAccount();
  const board = useQuery({
    queryKey: coinKeys.board,
    queryFn: fetchBoard,
    refetchInterval: 60_000,
  });
  const ranking = useMemo(
    () => (board.data ? sortRanking(board.data.ranking, "earned") : []),
    [board.data],
  );

  return (
    <Panel accent="orange" className="h-full p-4 sm:p-6">
      <PanelHeader>
        <div className="flex items-center gap-2">
          <Trophy
            className="h-5 w-5 text-accent"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <PanelTitle>Münzstelle</PanelTitle>
        </div>
        <Badge variant="accent">Live-Daten-Tafel</Badge>
      </PanelHeader>

      <div className="space-y-4">
        {account.isError ? (
          <ErrorState
            title="Kontostand nicht erreichbar"
            message={account.error.message}
            onRetry={() => void account.refetch()}
          />
        ) : (
          <StatGrid columns={2}>
            <StatItem
              label="Kontostand"
              value={account.data ? `${account.data.balance} Coins` : "–"}
              variant="mono"
              data-coins-hub-balance=""
            />
            <StatItem
              label="Verdient"
              value={account.data ? `${account.data.earned} Coins` : "–"}
              variant="mono"
            />
          </StatGrid>
        )}

        {board.isPending ? (
          <LoadingState label="Rangliste wird geladen …" />
        ) : board.isError ? (
          <ErrorState
            title="Rangliste nicht erreichbar"
            message={board.error.message}
            onRetry={() => void board.refetch()}
          />
        ) : ranking.length ? (
          <section aria-label="Rangliste nach verdienten Coins">
            <ol className="divide-y divide-line-soft">
              {ranking.map((entry, index) => {
                const own = entry.slug === slug;
                return (
                  <li
                    key={entry.slug}
                    data-coins-hub-own={own ? "" : undefined}
                    aria-current={own ? "true" : undefined}
                    className={`flex items-center justify-between gap-3 px-2 py-2 ${
                      own
                        ? "border-l-[length:var(--stripe)] border-l-orange bg-surface-2"
                        : ""
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span className="w-9 shrink-0 font-mono text-sm font-bold text-accent">
                        #{String(index + 1).padStart(2, "0")}
                      </span>
                      <Link
                        to={`/profil/${encodeURIComponent(entry.slug)}#muenzkonto`}
                        className="min-w-0 wrap-anywhere font-extrabold uppercase text-fg hover:text-link"
                      >
                        {entry.name}
                      </Link>
                      {own && <Badge variant="accent">Du</Badge>}
                    </span>
                    <span className="shrink-0 font-mono text-sm font-bold tabular-nums">
                      {entry.earned} Coins
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        ) : (
          <EmptyState title="Noch keine Konten vorhanden" />
        )}

        <div className="flex flex-wrap gap-2">
          <Button variant="primary" asChild>
            <Link to="/muenztafel">
              <Trophy
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Zur Rangliste
            </Link>
          </Button>
          <Button asChild>
            <Link to="/shop">
              <ShoppingBag
                className="h-4 w-4"
                strokeWidth={2.25}
                aria-hidden="true"
              />
              Zum IBSO-Shop
            </Link>
          </Button>
        </div>
      </div>
    </Panel>
  );
}
