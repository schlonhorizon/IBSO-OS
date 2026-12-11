import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import {
  buildLaufbandItems,
  buildTafelnByFormat,
  type LaufbandItem,
} from "../catalog";
import { useTafeln } from "../state";
import { useFitWords } from "./use-fit-words";

function LaufbandChip({
  item,
  duplicate,
  onCopy,
}: {
  item: LaufbandItem;
  duplicate: boolean;
  onCopy: (text: string) => void;
}) {
  const className = `tafel-laufband__chip tafel-laufband__chip--${item.tone}`;
  const content = (
    <>
      {item.avatar && (
        <img className="tafel-laufband__avatar" src={item.avatar} alt="" />
      )}
      {item.kicker && (
        <span className="tafel-laufband__kicker">{item.kicker}</span>
      )}
      <span>{item.text}</span>
    </>
  );

  if (item.copyText) {
    return (
      <button
        type="button"
        className={className}
        title={item.title}
        tabIndex={duplicate ? -1 : undefined}
        onClick={() => onCopy(item.copyText ?? "")}
      >
        {content}
      </button>
    );
  }

  if (item.href) {
    return (
      <Link
        to={item.href}
        className={className}
        tabIndex={duplicate ? -1 : undefined}
      >
        {content}
      </Link>
    );
  }

  return <span className={className}>{content}</span>;
}

/** Tempo in Pixel pro Sekunde aus dem Token `--tafel-laufband-speed`, unabhängig von der Zahl der Einträge. */
function useConstantSpeed(active: boolean, itemCount: number) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: Anzahl der Einträge ändert die Länge
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!active || !track) return;
    const apply = () => {
      const group = track.firstElementChild;
      if (!(group instanceof HTMLElement)) return;
      const speed = Number.parseFloat(
        getComputedStyle(track).getPropertyValue("--tafel-laufband-speed"),
      );
      if (!(speed > 0) || group.offsetWidth <= 0) return;
      track.style.setProperty(
        "--tafel-laufband-dur",
        `${(group.offsetWidth / speed).toFixed(2)}s`,
      );
    };
    apply();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(apply);
    observer.observe(track);
    return () => observer.disconnect();
  }, [active, itemCount]);
  return trackRef;
}

export function TafelLaufband() {
  const {
    enabled,
    reducedMotion,
    data,
    contributions,
    availableRoutes,
    copyBlueprint,
  } = useTafeln();
  const [expiryTick, setExpiryTick] = useState(0);

  useEffect(() => {
    void expiryTick;
    const now = Date.now();
    let nextExpiry: number | null = null;
    for (const item of contributions) {
      if (item.kind !== "custom" && item.kind !== "info") continue;
      if (item.expiresAt === undefined) continue;
      const ms = Date.parse(item.expiresAt);
      if (Number.isFinite(ms) && ms > now) {
        if (nextExpiry === null || ms < nextExpiry) {
          nextExpiry = ms;
        }
      }
    }
    if (nextExpiry === null) return;
    const delay = Math.max(0, Math.min(nextExpiry - now + 50, 2_147_000_000));
    const timer = setTimeout(() => setExpiryTick((t) => t + 1), delay);
    return () => clearTimeout(timer);
  }, [contributions, expiryTick]);

  const items = useMemo(() => {
    void expiryTick;
    return buildLaufbandItems(
      buildTafelnByFormat(data, {
        now: new Date(),
        availableRoutes,
        contributions,
      }),
    );
  }, [data, availableRoutes, contributions, expiryTick]);

  const fitRef = useFitWords<HTMLElement>();
  const trackRef = useConstantSpeed(
    enabled && !reducedMotion && items.length > 0,
    items.length,
  );

  if (!enabled || items.length === 0) {
    return null;
  }

  if (reducedMotion) {
    const spotlight = items[0];
    if (!spotlight) {
      return null;
    }
    return (
      <aside
        ref={fitRef}
        className="tafel-laufband tafel-laufband--static tafel-world"
        aria-label="Tafel-Hinweis"
      >
        <LaufbandChip
          item={spotlight}
          duplicate={false}
          onCopy={(text) => {
            void copyBlueprint(text);
          }}
        />
      </aside>
    );
  }

  return (
    <aside className="tafel-laufband tafel-world" aria-label="Tafel-Laufband">
      <div className="tafel-laufband__viewport">
        <div className="tafel-laufband__track" ref={trackRef}>
          <div className="tafel-laufband__group">
            {items.map((item) => (
              <LaufbandChip
                key={`a-${item.id}`}
                item={item}
                duplicate={false}
                onCopy={(text) => {
                  void copyBlueprint(text);
                }}
              />
            ))}
          </div>
          <div className="tafel-laufband__group" aria-hidden="true">
            {items.map((item) => (
              <LaufbandChip
                key={`b-${item.id}`}
                item={item}
                duplicate={true}
                onCopy={(text) => {
                  void copyBlueprint(text);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
}
