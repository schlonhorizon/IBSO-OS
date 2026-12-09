import { useId, useState } from "react";
import { Input, Panel, PanelTitle } from "../../ui";
import { formatNumber } from "../../ui/charts";

export interface SearchRow {
  key: string;
  label: string;
  value: number;
}

type SortKey = "label" | "value";

/** Durchsuchbare und sortierbare Tabelle (Bautypen, Maschinen je Rezept). */
export function SearchTable({
  title,
  rows,
  labelHeader = "Eintrag",
  valueHeader = "Anzahl",
}: {
  title: string;
  rows: ReadonlyArray<SearchRow>;
  labelHeader?: string;
  valueHeader?: string;
}) {
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({
    key: "value",
    desc: true,
  });
  const inputId = useId();
  const needle = query.trim().toLocaleLowerCase("de");
  const shown = rows
    .filter((row) => row.label.toLocaleLowerCase("de").includes(needle))
    .sort((a, b) => {
      const order =
        sort.key === "value"
          ? a.value - b.value
          : a.label.localeCompare(b.label, "de");
      return (
        (sort.desc ? -order : order) || a.label.localeCompare(b.label, "de")
      );
    });

  const header = (key: SortKey, text: string, align: string) => {
    const active = sort.key === key;
    return (
      <th
        scope="col"
        aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"}
        className={align}
      >
        <button
          type="button"
          className="cursor-pointer py-1 text-xs font-bold uppercase tracking-[0.08em] text-fg-dim hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue"
          onClick={() =>
            setSort({ key, desc: active ? !sort.desc : key === "value" })
          }
        >
          {text}
          <span aria-hidden="true">
            {active ? (sort.desc ? " ↓" : " ↑") : ""}
          </span>
        </button>
      </th>
    );
  };

  return (
    <Panel className="grid min-w-0 content-start gap-[var(--space-1)] p-[var(--space-2)]">
      <PanelTitle>{title}</PanelTitle>
      <label htmlFor={inputId} className="text-sm text-fg-dim">
        Suchen
      </label>
      <Input
        id={inputId}
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={`${rows.length} Einträge durchsuchen`}
      />
      <div className="max-h-96 min-w-0 overflow-auto">
        <table className="w-full text-left text-sm" aria-label={title}>
          <thead className="sticky top-0 bg-surface">
            <tr>
              {header("label", labelHeader, "")}
              {header("value", valueHeader, "text-right")}
            </tr>
          </thead>
          <tbody>
            {shown.map((row) => (
              <tr key={row.key} className="border-t border-line-soft">
                <th
                  scope="row"
                  className="wrap-anywhere py-1 pr-[var(--space-1)] font-normal"
                >
                  {row.label}
                </th>
                <td className="py-1 text-right font-mono tabular-nums">
                  {formatNumber(row.value)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="py-[var(--space-1)] text-sm text-fg-dim">
            Kein Eintrag passt zur Suche.
          </p>
        )}
      </div>
      <p aria-live="polite" className="text-xs text-fg-dim">
        {shown.length} von {rows.length} Einträgen
      </p>
    </Panel>
  );
}
