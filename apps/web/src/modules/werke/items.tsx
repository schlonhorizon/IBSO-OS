import { gameData } from "@ibso/shared/gamedata";
import {
  ItemIcon,
  type ItemIconSize,
  ItemPicker,
  normalizeSearchText,
} from "../../ui";
import { PRODUCT_OPTIONS, type ProductOption } from "./products";

const byId = new Map<string, ProductOption>(
  PRODUCT_OPTIONS.map((option) => [option.id, option]),
);
const optionIds = PRODUCT_OPTIONS.map((option) => option.id);

const SOLIDS = "Stückgut";
const FLUIDS = "Flüssigkeiten und Gase";

/** Produktbilder liegen wie die des Planers unter `public/planer`. */
export function productIconSrc(id: string) {
  return `/planer/${encodeURIComponent(id)}.webp`;
}

function productName(id: string) {
  return byId.get(id)?.name ?? gameData.items[id]?.nameDe ?? id;
}

/** Kleines Symbol vor einem Produktnamen in Listen und Verteilung. */
export function ProductIcon({
  product,
  name,
  size = "small",
}: {
  product: string;
  name: string;
  size?: ItemIconSize;
}) {
  return <ItemIcon src={productIconSrc(product)} name={name} size={size} />;
}

/** Suche nach dem deutschen Namen, Treffer nach Stückgut und Flüssigkeiten gruppiert. */
function groupProducts(options: readonly string[], search: string) {
  const query = normalizeSearchText(search.trim());
  const solids: string[] = [];
  const fluids: string[] = [];
  for (const id of options) {
    if (!normalizeSearchText(productName(id)).includes(query)) continue;
    (byId.get(id)?.unit === "m3" ? fluids : solids).push(id);
  }
  return [[SOLIDS, solids] as const, [FLUIDS, fluids] as const].filter(
    ([, ids]) => ids.length > 0,
  );
}

/** Produktauswahl mit Bildern und Suche, bedienbar per Tastatur. */
export function ProductPicker({
  label = "Produkt",
  value,
  onChange,
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <ItemPicker
      label={label}
      value={value}
      options={optionIds}
      onChange={onChange}
      getName={productName}
      getIconSrc={productIconSrc}
      groupOptions={groupProducts}
      texts={{
        placeholder: "Produkt wählen",
        title: "Produkt wählen",
        searchLabel: "Produkte suchen",
        empty: "Keine passenden Produkte.",
      }}
    />
  );
}
