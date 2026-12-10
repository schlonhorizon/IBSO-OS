import type { ProductUnit } from "@ibso/shared";
import { gameData } from "@ibso/shared/gamedata";

export interface ProductInfo {
  product: string;
  productName: string;
  unit: ProductUnit;
}

export function isKnownProduct(product: string) {
  return Object.hasOwn(gameData.items, product);
}

/** Flüssigkeiten und Gase in m³/min, alles andere in Stück/min. */
export function productInfo(product: string): ProductInfo {
  const item = Object.hasOwn(gameData.items, product)
    ? gameData.items[product]
    : undefined;
  return {
    product,
    productName: item?.nameDe ?? product,
    unit: item && item.form !== "solid" ? "m3" : "items",
  };
}
