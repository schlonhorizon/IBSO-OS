import { type ReactNode, useState } from "react";
import { cn } from "../cn";
import { Panel, PanelTitle } from "../panel";
import { SegmentedControl } from "../segmented-control";

export interface ChartTable {
  columns: ReadonlyArray<string>;
  rows: ReadonlyArray<ReadonlyArray<string | number>>;
}

export interface ChartFrameProps {
  title: string;
  /** Kurzfassung für Screenreader; wird Teil des aria-label der Diagrammgruppe. */
  summary: string;
  table: ChartTable;
  children: ReactNode;
  className?: string;
}

type View = "chart" | "table";
const views = [
  { value: "chart", label: "Diagramm" },
  { value: "table", label: "Tabelle" },
] as const;

/** Rahmen für Diagramme mit Umschalter Diagramm/Tabelle. Beide zeigen dieselben Zahlen. */
export function ChartFrame({
  title,
  summary,
  table,
  children,
  className,
}: ChartFrameProps) {
  const [view, setView] = useState<View>("chart");
  return (
    <Panel
      className={cn(
        "grid min-w-0 content-start gap-[var(--space-2)] p-[var(--space-2)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-[var(--space-1)]">
        <PanelTitle>{title}</PanelTitle>
        <SegmentedControl
          ariaLabel={`Ansicht für ${title}`}
          options={views}
          value={view}
          onValueChange={setView}
          className="w-full sm:w-72"
        />
      </div>
      {view === "chart" ? (
        <figure
          aria-label={`${title}. ${summary}`}
          className="m-0 grid min-w-0 gap-[var(--space-2)]"
        >
          {children}
        </figure>
      ) : (
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{title}</caption>
            <thead>
              <tr>
                {table.columns.map((column, index) => (
                  <th
                    scope="col"
                    key={column}
                    className={cn(
                      "py-1 pr-[var(--space-1)] text-xs uppercase tracking-[0.08em] text-fg-dim",
                      index > 0 && "text-right",
                    )}
                  >
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr
                  key={String(row[0])}
                  className="border-t border-line-soft align-top"
                >
                  {row.map((cell, index) => {
                    const Cell = index === 0 ? "th" : "td";
                    return (
                      <Cell
                        key={`${row[0]}-${table.columns[index]}`}
                        scope={index === 0 ? "row" : undefined}
                        className={cn(
                          "wrap-anywhere py-[var(--space-1)] pr-[var(--space-1)]",
                          index === 0
                            ? "font-normal"
                            : "text-right font-mono tabular-nums",
                        )}
                      >
                        {cell}
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}
