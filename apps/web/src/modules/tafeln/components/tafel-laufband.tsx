import { useMemo } from "react";
import { Link } from "react-router";
import {
  buildLaufbandItems,
  buildTafelnByFormat,
  type LaufbandItem,
} from "../catalog";
import { useTafeln } from "../state";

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

export function TafelLaufband() {
  const { enabled, reducedMotion, data, availableRoutes, copyBlueprint } =
    useTafeln();

  const items = useMemo(
    () => buildLaufbandItems(buildTafelnByFormat(data, { availableRoutes })),
    [data, availableRoutes],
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
        <div className="tafel-laufband__track">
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
