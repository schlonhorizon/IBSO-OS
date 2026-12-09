import {
  type ContributedTafel,
  coinRules,
  normalizeTafelDesign,
  normalizeTafelFormat,
  type SessionProfile,
} from "@ibso/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLocation, useMatch } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { FeedActionContext } from "../../core/feed-action";
import { gameResetEvent } from "../../core/game-reset";
import {
  type ProfileTabContribution,
  useRegisterProfileTabs,
} from "../../core/profile-tabs";
import { useRegisterTafelContributions } from "../../core/tafel-slot";
import { Button, ErrorState, LoadingState } from "../../ui";
import {
  CoinBalancePanel,
  CoinInventoryPanel,
  CoinStatementPanel,
  CoinTransferPanel,
} from "./account";
import {
  acknowledgeNotices,
  type Board,
  claimLoginEffect,
  coinKeys,
  fetchAccount,
  fetchBoard,
  fetchNotices,
  noticePollMs,
  reportVisibility,
} from "./api";
import { BalanceControl, type DutyProgress } from "./balance-control";
import { getLoginEffect } from "./effects";
import { CoinFeedAction } from "./feed-action";
import { TransferNotice } from "./transfer-notice";

interface CoinsContextValue {
  progress: DutyProgress | null;
  visible: boolean;
  board: Board | undefined;
  tafelnEnabled: boolean;
}

const CoinsContext = createContext<CoinsContextValue>({
  board: undefined,
  visible: false,
  progress: null,
  tafelnEnabled: true,
});

function readTafelnDomEnabled(): boolean {
  if (typeof document === "undefined") return true;
  return document.documentElement.getAttribute("data-tafeln") !== "off";
}

function isTabVisible(): boolean {
  if (typeof document === "undefined") return false;
  return document.visibilityState === "visible";
}

function setAutoAttr(
  element: HTMLElement | null | undefined,
  attr: "data-coin-frame" | "data-coin-name-color" | "data-coin-name-style",
  value: string | undefined,
) {
  if (!element) return;
  if (value) {
    element.setAttribute(attr, value);
    element.setAttribute("data-coin-auto", "1");
  } else if (element.getAttribute("data-coin-auto") === "1") {
    element.removeAttribute(attr);
  }
}

function parseProfileSlug(href: string | null): string | null {
  if (!href?.startsWith("/profil/")) return null;
  const raw = href.slice("/profil/".length).split(/[?#]/)[0];
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function applyCosmeticsToDom(
  root: HTMLElement,
  cosmetics: Board["cosmetics"],
  pathname: string,
) {
  const frames = new Map<string, string>();
  const colors = new Map<string, string>();
  const styles = new Map<string, string>();
  for (const item of cosmetics) {
    if (item.kind === "frame") frames.set(item.slug, item.value);
    if (item.kind === "name-color") colors.set(item.slug, item.value);
    if (item.kind === "name-style") styles.set(item.slug, item.value);
  }

  // Profilseite (/profil/:slug): Überschrift und Profilfoto-Rahmen
  const profileMatch = pathname.match(/^\/profil\/([^/]+)$/);
  const profileSection = root.querySelector<HTMLElement>(
    'section[aria-label^="Akte von "]',
  );
  if (profileMatch?.[1] && profileSection) {
    let slug = profileMatch[1];
    try {
      slug = decodeURIComponent(slug);
    } catch {
      /* roh belassen */
    }
    const heading = profileSection.querySelector<HTMLElement>("h1");
    const style = styles.get(slug);
    const color = style ? undefined : colors.get(slug);
    setAutoAttr(heading, "data-coin-name-style", style);
    setAutoAttr(heading, "data-coin-name-color", color);
    const photoImg = profileSection.querySelector<HTMLImageElement>("img");
    setAutoAttr(photoImg?.parentElement, "data-coin-frame", frames.get(slug));
  }

  // Profil-Links im Feed, im Team usw.
  const links = root.querySelectorAll<HTMLAnchorElement>('a[href^="/profil/"]');
  for (const link of links) {
    if (link.closest("[data-coin-own-render]")) continue;
    const slug = parseProfileSlug(link.getAttribute("href"));
    if (!slug) continue;

    const frame = frames.get(slug);
    const style = styles.get(slug);
    const color = style ? undefined : colors.get(slug);

    const avatar = link.querySelector<HTMLElement>('[data-slot="avatar"]');
    if (avatar) {
      setAutoAttr(avatar, "data-coin-frame", frame);
    } else {
      const cardPhoto = link.querySelector<HTMLImageElement>("img");
      if (cardPhoto?.parentElement && cardPhoto.parentElement !== link) {
        setAutoAttr(cardPhoto.parentElement, "data-coin-frame", frame);
      }
    }

    const nameTarget =
      link.querySelector<HTMLElement>("span.wrap-anywhere") ??
      link.querySelector<HTMLElement>("h2") ??
      (!avatar && !link.querySelector("img") ? link : null);
    setAutoAttr(nameTarget, "data-coin-name-style", style);
    setAutoAttr(nameTarget, "data-coin-name-color", color);
  }
}

function LoginEffectOverlay({
  effectId,
  onDismiss,
}: {
  effectId: string;
  onDismiss: () => void;
}) {
  const effect = getLoginEffect(effectId);
  const EffectComponent = effect.Component;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onDismiss();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onDismiss]);

  return (
    <div
      className="coin-confetti-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={effect.ariaLabel}
    >
      <EffectComponent onComplete={onDismiss} />
      <div className="coin-confetti-card space-y-4">
        <div className="flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.14em] text-neon">
          <Sparkles className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          <span>{effect.kicker}</span>
        </div>
        <h2 className="text-3xl font-black font-wider uppercase text-white">
          {effect.heading}
        </h2>
        <p className="text-sm text-fg-dim">{effect.description}</p>
        <div className="pt-2">
          <Button variant="primary" onClick={onDismiss}>
            Weiter zum Dienst
          </Button>
        </div>
      </div>
    </div>
  );
}

export function CoinsProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const location = useLocation();
  const [tafelnEnabled, setTafelnEnabled] = useState(readTafelnDomEnabled);
  const [visible, setVisible] = useState(isTabVisible);
  const [progress, setProgress] = useState<DutyProgress | null>(null);
  const reportedVisible = useRef(false);
  const [activeLoginEffect, setActiveLoginEffect] = useState<string | null>(
    null,
  );
  const loginEffectCheckedRef = useRef(false);

  const boardQuery = useQuery({
    queryKey: coinKeys.board,
    queryFn: fetchBoard,
    staleTime: 30_000,
    refetchInterval: 60_000,
    retry: false,
  });

  // Meldungen über erhaltene Überweisungen: beim Laden und im Intervall
  const noticesQuery = useQuery({
    queryKey: coinKeys.notices,
    queryFn: fetchNotices,
    refetchInterval: noticePollMs,
    retry: false,
  });
  const [closedUpTo, setClosedUpTo] = useState(0);
  const seenNoticeId = useRef<number | null>(null);
  const acknowledge = useMutation({
    mutationFn: acknowledgeNotices,
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: coinKeys.notices }),
  });
  const notices = noticesQuery.data;
  const newestNoticeId = notices?.items.at(-1)?.id ?? 0;
  useEffect(() => {
    // Neue Eingänge: Guthaben und Konto ohne Neuladen aktualisieren.
    if (!notices) return;
    const previous = seenNoticeId.current;
    seenNoticeId.current = newestNoticeId;
    if (previous !== null && newestNoticeId > previous) {
      void queryClient.invalidateQueries({ queryKey: coinKeys.all });
    }
  }, [notices, newestNoticeId, queryClient]);
  const openNotices =
    notices && newestNoticeId > closedUpTo ? notices : undefined;

  // 1. data-tafeln Attribut beobachten
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setTafelnEnabled(readTafelnDomEnabled());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-tafeln"],
    });
    return () => observer.disconnect();
  }, []);

  // 2. Sichtbarkeitsimpuls für Tafel-Coins (Server zählt, Browser meldet nur sichtbar)
  useEffect(() => {
    if (typeof document === "undefined") return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let sequence = 0;

    const sendPulse = (visible: boolean) => {
      if (!visible && !reportedVisible.current) return;
      reportedVisible.current = visible;
      const request = ++sequence;
      if (!visible) setProgress(null);
      void reportVisibility(visible)
        .then((result) => {
          if (visible && request === sequence)
            setProgress({ ...result, receivedAt: Date.now() });
          if (result.awarded) {
            void queryClient.invalidateQueries({ queryKey: coinKeys.all });
          }
        })
        .catch(() => {
          if (request === sequence) setProgress(null);
        });
    };

    const evaluate = () => {
      clearInterval(timer);
      timer = undefined;
      setVisible(isTabVisible());
      if (tafelnEnabled && isTabVisible()) {
        sendPulse(true);
        timer = setInterval(() => {
          if (tafelnEnabled && isTabVisible()) {
            sendPulse(true);
          }
        }, coinRules.visibilityPulseMs);
      } else {
        sendPulse(false);
      }
    };

    const onVisibilityChange = () => evaluate();
    const onGameReset = ({ detail }: WindowEventMap[typeof gameResetEvent]) => {
      if (detail.area !== "coins" && detail.area !== "all") return;
      setProgress(null);
      if (tafelnEnabled && isTabVisible()) {
        sendPulse(true);
      }
    };

    evaluate();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener(gameResetEvent, onGameReset);

    return () => {
      clearInterval(timer);
      ++sequence;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener(gameResetEvent, onGameReset);
    };
  }, [tafelnEnabled, queryClient]);

  // 3. Effekt für die aktuelle Anmeldesitzung abholen
  useEffect(() => {
    if (typeof window === "undefined" || loginEffectCheckedRef.current) return;
    loginEffectCheckedRef.current = true;
    void claimLoginEffect()
      .then((effect) => {
        if (effect) {
          setActiveLoginEffect(effect);
          void queryClient.invalidateQueries({ queryKey: coinKeys.all });
        }
      })
      .catch(() => {
        /* Hintergrundabfrage stört die Oberfläche nicht. */
      });
  }, [queryClient]);

  // 4. Aktive Rahmen & Namensfarben auf Profil und Feed anwenden
  const cosmetics = boardQuery.data?.cosmetics;
  useEffect(() => {
    if (typeof document === "undefined" || !cosmetics) return;
    const main = document.getElementById("main-content");
    if (!main) return;

    const run = () => applyCosmeticsToDom(main, cosmetics, location.pathname);
    run();

    const observer = new MutationObserver(run);
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [cosmetics, location.pathname]);

  // 5. Kontostand nach neuen Feed-Beiträgen aktualisieren
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPostCreated = () => {
      void queryClient.invalidateQueries({ queryKey: coinKeys.all });
    };
    window.addEventListener("ibso:feed-post-created", onPostCreated);
    return () =>
      window.removeEventListener("ibso:feed-post-created", onPostCreated);
  }, [queryClient]);

  // 6. Eigene 24-h-Tafeln und Rangliste über den Kern-Slot an das Tafeln-Modul melden
  const contributedTafeln = useMemo<readonly ContributedTafel[]>(() => {
    const board = boardQuery.data;
    if (!board) return [];
    const list: ContributedTafel[] = [];

    for (const spotlight of board.spotlights) {
      if (!spotlight.text || !spotlight.expiresAt) continue;
      list.push({
        kind: "custom",
        id: `coins:tafel:${spotlight.id}`,
        format: normalizeTafelFormat(spotlight.format),
        text: spotlight.text,
        buyerName: spotlight.name,
        buyerSlug: spotlight.slug,
        design: normalizeTafelDesign(spotlight.design),
        expiresAt: spotlight.expiresAt,
        href: "/muenztafel",
      });
    }

    if (board.ranking.length > 0) {
      list.push({
        kind: "ranking",
        id: "coins:rangliste",
        format: "l",
        kicker: "Münztafel",
        title: "Coin-Rangliste",
        rows: board.ranking.slice(0, 5).map((entry, index) => ({
          rank: index + 1,
          name: entry.name,
          value: `${entry.earned} Coins`,
          slug: entry.slug,
        })),
        href: "/muenztafel",
      });
    }

    return list;
  }, [boardQuery.data]);

  useRegisterTafelContributions("coins", contributedTafeln);

  // 7. Profil-Reiter über den Kern-Slot registrieren (ohne Modul-Importe)
  const profileMatch = useMatch("/profil/:slug");
  const profileSlug = profileMatch?.params.slug;
  const profileAccount = useQuery({
    queryKey: coinKeys.account(profileSlug ?? ""),
    queryFn: () => fetchAccount(profileSlug ?? ""),
    enabled: Boolean(profileSlug),
    retry: false,
  });

  const accountData = profileAccount.data;
  const accountPending = profileAccount.isPending;
  const accountError = profileAccount.isError ? profileAccount.error : null;
  const refetchAccount = profileAccount.refetch;

  const profileTabs = useMemo<readonly ProfileTabContribution[]>(() => {
    if (!profileSlug) return [];

    const tabs: ProfileTabContribution[] = [
      {
        id: "muenzkonto",
        label: "Münzkonto",
        order: 20,
        render: () => {
          if (accountPending) {
            return (
              <div id="muenzkonto">
                <LoadingState label="Münzkonto wird geladen …" />
              </div>
            );
          }
          if (accountError || !accountData) {
            return (
              <div id="muenzkonto">
                <ErrorState
                  title="Münzkonto nicht erreichbar"
                  message={
                    accountError instanceof Error
                      ? accountError.message
                      : "Münzkonto nicht erreichbar."
                  }
                  onRetry={() => void refetchAccount()}
                />
              </div>
            );
          }
          return (
            <section
              id="muenzkonto"
              aria-label={`Münzkonto von ${accountData.name}`}
              data-coin-own-render=""
            >
              <CoinBalancePanel data={accountData} />
            </section>
          );
        },
      },
    ];

    if (accountData && (!accountData.isOwn || accountData.canAdjust)) {
      tabs.push({
        id: "ueberweisen",
        label: "Überweisen",
        order: 30,
        render: () => (
          <section
            id="ueberweisen"
            aria-label={`Buchung veranlassen für ${accountData.name}`}
            data-coin-own-render=""
          >
            <CoinTransferPanel slug={profileSlug} data={accountData} />
          </section>
        ),
      });
    }

    if (accountData?.statement) {
      const statement = accountData.statement;
      tabs.push({
        id: "kontoauszug",
        label: "Kontoauszug",
        order: 40,
        render: () => (
          <section
            id="kontoauszug"
            aria-label={`Kontoauszug von ${accountData.name}`}
            data-coin-own-render=""
          >
            <CoinStatementPanel entries={statement} />
          </section>
        ),
      });
    }

    if (accountData?.isOwn) {
      tabs.push({
        id: "inventar",
        label: "Inventar",
        order: 50,
        render: () => (
          <section
            id="inventar"
            aria-label={`Inventar von ${accountData.name}`}
            data-coin-own-render=""
          >
            <CoinInventoryPanel data={accountData} />
          </section>
        ),
      });
    }

    return tabs;
  }, [profileSlug, accountPending, accountError, accountData, refetchAccount]);

  useRegisterProfileTabs("coins", profileTabs);

  const value = useMemo<CoinsContextValue>(
    () => ({ board: boardQuery.data, tafelnEnabled, progress, visible }),
    [boardQuery.data, tafelnEnabled, progress, visible],
  );

  return (
    <CoinsContext.Provider value={value}>
      <FeedActionContext.Provider value={CoinFeedAction}>
        {children}
      </FeedActionContext.Provider>
      {openNotices && (
        <TransferNotice
          notices={openNotices}
          pending={acknowledge.isPending}
          onAcknowledge={() => acknowledge.mutate(newestNoticeId)}
          onClose={() => setClosedUpTo(newestNoticeId)}
        />
      )}
      {activeLoginEffect && (
        <LoginEffectOverlay
          effectId={activeLoginEffect}
          onDismiss={() => setActiveLoginEffect(null)}
        />
      )}
    </CoinsContext.Provider>
  );
}

export function CoinHeaderControl() {
  const { progress, tafelnEnabled, visible } = useContext(CoinsContext);
  const profile =
    useQueryClient().getQueryData<SessionProfile>(sessionQueryKey);
  if (!profile) return null;
  return (
    <BalanceControl
      key={profile.slug}
      slug={profile.slug}
      progress={progress}
      visible={visible}
      tafelnEnabled={tafelnEnabled}
    />
  );
}
