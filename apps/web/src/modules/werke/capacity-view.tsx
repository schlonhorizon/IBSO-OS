import {
  CAPACITY_STATUS_LABELS,
  type CapacityResult,
  type CapacityStatus,
  PRODUCT_UNIT_LABELS,
  type ProductUnit,
} from "@ibso/shared";
import { ChevronRight } from "lucide-react";
import { Fragment, useState } from "react";
import { Link } from "react-router";
import {
  Badge,
  type BadgeVariant,
  cn,
  EmptyState,
  ErrorState,
  Input,
  LoadingState,
  SegmentedControl,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  StatGrid,
  StatItem,
  Toggle,
} from "../../ui";
import { useCapacityQuery } from "./api";

type CapacityProduct = CapacityResult["products"][number];

export const CAPACITY_SORTS = [
  "frei_ab",
  "frei_auf",
  "produkt",
  "verplant_ab",
  "produziert_ab",
] as const;
export type CapacitySort = (typeof CAPACITY_SORTS)[number];

const SORT_LABELS: Record<CapacitySort, string> = {
  frei_ab: "Frei, absteigend",
  frei_auf: "Frei, aufsteigend",
  produkt: "Produkt A–Z",
  verplant_ab: "Verplant, absteigend",
  produziert_ab: "Produziert, absteigend",
};

export const CAPACITY_FILTERS = ["alle", "frei", "probleme"] as const;
export type CapacityFilter = (typeof CAPACITY_FILTERS)[number];

export interface CapacityControls {
  q: string;
  sort: CapacitySort;
  filter: CapacityFilter;
}

export const DEFAULT_CAPACITY_SORT: CapacitySort = "frei_ab";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

export function amount(value: number) {
  return number.format(value);
}

export function unitLabel(unit: ProductUnit) {
  return PRODUCT_UNIT_LABELS[unit];
}

/** Suche, Filter und Sortierung der Produktzeilen (rein, ohne Zustand). */
export function arrangeProducts(
  products: readonly CapacityProduct[],
  { q, sort, filter }: CapacityControls,
): CapacityProduct[] {
  const needle = q.trim().toLocaleLowerCase("de");
  const byName = (a: CapacityProduct, b: CapacityProduct) =>
    a.productName.localeCompare(b.productName, "de");
  return products
    .filter((entry) => {
      if (needle && !entry.productName.toLocaleLowerCase("de").includes(needle))
        return false;
      if (filter === "frei") return entry.free > 0;
      if (filter === "probleme") return entry.status !== "ok";
      return true;
    })
    .sort((a, b) => {
      switch (sort) {
        case "frei_auf":
          return a.free - b.free || byName(a, b);
        case "produkt":
          return byName(a, b);
        case "verplant_ab":
          return b.planned - a.planned || byName(a, b);
        case "produziert_ab":
          return b.produced - a.produced || byName(a, b);
        default:
          return b.free - a.free || byName(a, b);
      }
    });
}

const badgeVariants: Record<CapacityStatus, BadgeVariant> = {
  ok: "valid",
  reserve: "neutral",
  ueberbucht: "withdrawn",
};

const badgeExtra: Record<CapacityStatus, string> = {
  ok: "",
  reserve: "border-warning text-warning bg-transparent",
  ueberbucht: "",
};

export function StatusBadge({ status }: { status: CapacityStatus }) {
  return (
    <Badge variant={badgeVariants[status]} className={badgeExtra[status]}>
      {CAPACITY_STATUS_LABELS[status]}
    </Badge>
  );
}

const rowStripe: Record<CapacityStatus, string> = {
  ok: "border-l-transparent",
  reserve: "border-l-warning",
  ueberbucht: "border-l-danger",
};

/** Anteil verplant, Reserve und frei an der Produktion; Farben nur über Tokens. */
export function CapacityBar({ product }: { product: CapacityProduct }) {
  const total = Math.max(product.produced, product.planned + product.reserve);
  const scale = total > 0 ? 100 / total : 0;
  const planned = product.planned * scale;
  const reserve = product.reserve * scale;
  const free = Math.max(0, product.free) * scale;
  return (
    <svg
      viewBox="0 0 100 16"
      preserveAspectRatio="none"
      role="img"
      aria-label={`${product.productName}: ${amount(product.planned)} verplant, ${amount(product.reserve)} Reserve, ${amount(product.free)} frei`}
      className="block h-[var(--space-2)] w-full min-w-24 border-[length:var(--border-thin)] border-line-soft bg-surface-2"
    >
      <rect
        x="0"
        y="0"
        width={planned}
        height="16"
        className={
          product.status === "ueberbucht" ? "fill-danger" : "fill-fg-dim"
        }
      />
      <rect
        x={planned}
        y="0"
        width={reserve}
        height="16"
        className="fill-warning"
      />
      <rect
        x={planned + reserve}
        y="0"
        width={free}
        height="16"
        className="fill-success"
      />
    </svg>
  );
}

export function CapacityDetail({ product }: { product: CapacityProduct }) {
  const unit = unitLabel(product.unit);
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <section aria-label={`Erzeuger von ${product.productName}`}>
        <h4 className="mb-2 font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Erzeugt von
        </h4>
        {product.producers.length === 0 ? (
          <p className="text-sm text-fg-dim">Kein zählendes Werk erzeugt es.</p>
        ) : (
          <ul className="text-sm">
            {product.producers.map((producer) => (
              <li
                key={producer.werk.id}
                className="flex flex-wrap justify-between gap-x-4 border-b-[length:var(--border-thin)] border-line-soft py-1.5 last:border-b-0"
              >
                <Link
                  to={`/werke/${producer.werk.id}`}
                  className="font-bold underline underline-offset-2"
                >
                  {producer.werk.name}
                </Link>
                <span className="font-mono text-fg-dim">
                  {amount(producer.rate)} {unit}
                  {producer.reserve > 0 &&
                    ` · Reserve ${amount(producer.reserve)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-label={`Bezieher von ${product.productName}`}>
        <h4 className="mb-2 font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          Bezogen von
        </h4>
        {product.deliveries.length === 0 ? (
          <p className="text-sm text-fg-dim">Noch an kein Werk geliefert.</p>
        ) : (
          <ul className="text-sm">
            {product.deliveries.map((delivery) => (
              <li
                key={`${delivery.from.id}-${delivery.to.id}`}
                className="flex flex-wrap justify-between gap-x-4 border-b-[length:var(--border-thin)] border-line-soft py-1.5 last:border-b-0"
              >
                <span className="min-w-0 wrap-anywhere">
                  <Link
                    to={`/werke/${delivery.to.id}`}
                    className="font-bold underline underline-offset-2"
                  >
                    {delivery.to.name}
                  </Link>
                  <span className="text-fg-dim"> aus {delivery.from.name}</span>
                </span>
                <span className="font-mono text-fg-dim">
                  {amount(delivery.rate)} {unit}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function PowerSummary({ power }: { power: CapacityResult["power"] }) {
  return (
    <StatGrid columns={3} role="group" aria-label="Strombilanz">
      <StatItem
        variant="mono"
        label="Erzeugt"
        value={`${amount(power.generatedMw)} MW`}
      />
      <StatItem
        variant="mono"
        label="Verbraucht"
        value={`${amount(power.consumedMw)} MW`}
      />
      <StatItem
        variant="mono"
        label={power.freeMw < 0 ? "Frei (Unterdeckung)" : "Frei"}
        value={
          <span className={cn(power.freeMw < 0 && "text-danger")}>
            {`${amount(power.freeMw)} MW`}
          </span>
        }
      />
    </StatGrid>
  );
}

function CapacityTable({ products }: { products: readonly CapacityProduct[] }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setOpen((previous) => {
      const next = new Set(previous);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const head = "px-3 py-2.5";
  return (
    <div className="overflow-x-auto border-[length:var(--border)] border-line">
      <table className="w-full min-w-[48rem] border-collapse text-left text-sm">
        <caption className="sr-only">Kapazität je Produkt</caption>
        <thead className="bg-surface-2 font-mono text-[11px] uppercase tracking-[0.1em] text-fg-dim">
          <tr>
            <th scope="col" className={head}>
              Produkt
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Produziert
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Verplant
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Reserve
            </th>
            <th scope="col" className={cn(head, "text-right")}>
              Frei
            </th>
            <th scope="col" className={head}>
              Anteil
            </th>
            <th scope="col" className={head}>
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => {
            const expanded = open.has(product.product);
            const detailId = `kapazitaet-${product.product}`;
            return (
              <Fragment key={product.product}>
                <tr
                  data-status={product.status}
                  className={cn(
                    "border-t border-l-[length:var(--stripe)] border-line hover:bg-hover",
                    rowStripe[product.status],
                  )}
                >
                  <th scope="row" className="px-3 py-2.5 font-bold">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={detailId}
                      onClick={() => toggle(product.product)}
                      className="group flex min-h-11 w-full min-w-0 cursor-pointer items-center gap-2 text-left hover:text-accent focus-visible:outline-[length:var(--border)] focus-visible:outline-offset-2 focus-visible:outline-blue"
                    >
                      <ChevronRight
                        aria-hidden="true"
                        strokeWidth={2.5}
                        className={cn(
                          "h-4 w-4 shrink-0 text-accent fx-transition-fast",
                          expanded && "rotate-90",
                        )}
                      />
                      <span className="min-w-0 wrap-anywhere">
                        {product.productName}
                        <span className="block font-mono text-[11px] font-normal text-fg-dim">
                          {unitLabel(product.unit)}
                        </span>
                      </span>
                    </button>
                  </th>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {amount(product.produced)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {amount(product.planned)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                    {amount(product.reserve)}
                  </td>
                  <td
                    className={cn(
                      "px-3 py-2.5 text-right font-mono font-bold tabular-nums",
                      product.free < 0 && "text-danger",
                    )}
                  >
                    {amount(product.free)}
                  </td>
                  <td className="w-44 px-3 py-2.5">
                    <CapacityBar product={product} />
                  </td>
                  <td className="px-3 py-2.5">
                    <StatusBadge status={product.status} />
                  </td>
                </tr>
                {expanded && (
                  <tr id={detailId} className="bg-surface-2">
                    <td colSpan={7} className="px-3 py-4">
                      <CapacityDetail product={product} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export interface CapacityViewProps {
  controls: CapacityControls;
  includePlanned: boolean;
  onControls: (patch: Partial<CapacityControls>) => void;
  onIncludePlanned: (value: boolean) => void;
}

export function CapacityView({
  controls,
  includePlanned,
  onControls,
  onIncludePlanned,
}: CapacityViewProps) {
  const capacity = useCapacityQuery(includePlanned);
  const products = capacity.data
    ? arrangeProducts(capacity.data.products, controls)
    : [];
  const filtered = Boolean(controls.q.trim() || controls.filter !== "alle");

  return (
    <div className="space-y-6">
      {capacity.data && <PowerSummary power={capacity.data.power} />}

      <div className="grid gap-3 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-end">
        <Input
          type="search"
          aria-label="Produkte durchsuchen"
          placeholder="Produkt suchen …"
          value={controls.q}
          onChange={(event) => onControls({ q: event.target.value })}
        />
        <Select
          value={controls.sort}
          onValueChange={(value) => onControls({ sort: value as CapacitySort })}
        >
          <SelectTrigger aria-label="Sortierung">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CAPACITY_SORTS.map((value) => (
              <SelectItem key={value} value={value}>
                {SORT_LABELS[value]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <SegmentedControl
          ariaLabel="Produkte filtern"
          value={controls.filter}
          onValueChange={(value) => onControls({ filter: value })}
          options={[
            { value: "alle", label: "Alle" },
            { value: "frei", label: "Nur freie" },
            { value: "probleme", label: "Nur Probleme" },
          ]}
        />
      </div>
      <Toggle
        pressed={includePlanned}
        onPressedChange={onIncludePlanned}
        label="Geplante Werke einrechnen"
        onLabel="An"
        offLabel="Aus"
        className="w-full sm:w-auto"
      />

      {capacity.isPending ? (
        <LoadingState label="Kapazität wird berechnet …" />
      ) : capacity.isError ? (
        <ErrorState
          message={capacity.error.message}
          onRetry={() => capacity.refetch()}
        />
      ) : products.length === 0 ? (
        <EmptyState
          title={filtered ? "Keine Treffer" : "Noch keine Produktion erfasst"}
          description={
            filtered
              ? "Für diese Auswahl liegt kein Produkt vor."
              : "Sobald ein Werk in Betrieb ist und Ausgänge hat, erscheint es hier."
          }
        />
      ) : (
        <CapacityTable products={products} />
      )}
    </div>
  );
}
