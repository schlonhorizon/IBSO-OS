// @vitest-environment jsdom
import type { CapacityResult, Werk, WerkRecipe } from "@ibso/shared";
import type { PlanWerkInput } from "@ibso/shared/planer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { capacityKey, werkeKey, werkRecipeKey } from "./api";
import { WerkFields } from "./werk-fields";
import {
  capacityWarning,
  productCapacity,
  werkLabel,
  werkOutputOptions,
  werkRateLabel,
} from "./werk-source";

const werk = (id: number, name: string, status: Werk["status"]): Werk => ({
  id,
  name,
  description: "",
  status,
  responsible: null,
  imageUrl: null,
  createdBy: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  archivedAt: null,
});

const recipe = (werkId: number): WerkRecipe => ({
  werkId,
  mode: "simple",
  plan: null,
  power: { consumptionMw: 0, generationMw: 0 },
  inputs: [
    {
      id: 1,
      product: "Desc_Stone_C",
      productName: "Kalkstein",
      unit: "items",
      rate: 480,
    },
  ],
  deliveries: [],
  outputs: [
    {
      id: 2,
      product: "Desc_Cement_C",
      productName: "Beton",
      unit: "items",
      rate: 160,
      byproduct: false,
      reserve: 0,
      planned: 120,
      free: 40,
      status: "ok",
      deliveries: [],
    },
    {
      id: 3,
      product: "Desc_Water_C",
      productName: "Wasser",
      unit: "m3",
      rate: 30,
      byproduct: true,
      reserve: 0,
      planned: 30,
      free: 0,
      status: "ok",
      deliveries: [],
    },
  ],
  orphanDeliveries: [],
});

// Bewusst andere Zahlen als im Rezept (free: 40): Die Kapazität kommt aus /kapazitaet.
const capacityResult = (cementFree: number): CapacityResult => ({
  includePlanned: false,
  products: [
    {
      product: "Desc_Cement_C",
      productName: "Beton",
      unit: "items",
      produced: 160,
      planned: 160 - cementFree,
      reserve: 0,
      free: cementFree,
      status: "ok",
      producers: [],
      deliveries: [],
    },
  ],
  power: { generatedMw: 0, consumedMw: 0, freeMw: 0 },
  undersupplied: [],
});

describe("Werk-Ausgänge", () => {
  it("bietet nur die Ausgänge des Werks an, nicht dessen Eingänge", () => {
    const options = werkOutputOptions(recipe(4));
    expect(options.map(({ product }) => product)).toEqual([
      "Desc_Cement_C",
      "Desc_Water_C",
    ]);
    expect(options[0]).toMatchObject({ name: "Beton", unit: "items" });
  });

  it("beschriftet Werke mit Status, außer sie sind in Betrieb", () => {
    expect(werkLabel({ name: "Beton", status: "in_betrieb" })).toBe("Beton");
    expect(werkLabel({ name: "Neubau", status: "im_bau" })).toBe(
      "Neubau · Im Bau",
    );
    expect(werkRateLabel(1234.5, "items")).toBe("1.234,5 Stk./min");
    expect(werkRateLabel(30, "m3")).toBe("30 m³/min");
  });
});

describe("Kapazitätswarnung", () => {
  const [beton, wasser] = werkOutputOptions(recipe(4));
  const cement = (free: number) => productCapacity(capacityResult(free), beton);

  it("liest die freie Kapazität des Produkts aus der Kapazitätsantwort", () => {
    expect(cement(160)).toMatchObject({ produced: 160, free: 160 });
    // Kein Werk in Betrieb erzeugt Wasser: keine freie Kapazität.
    expect(productCapacity(capacityResult(160), wasser)).toMatchObject({
      produced: 0,
      free: 0,
    });
    // Ohne Antwort ist die Kapazität unbekannt, es gibt keine Warnung.
    expect(productCapacity(undefined, beton)).toBeUndefined();
  });

  it("warnt bei 900/min über 160/min freier Kapazität, bei 160/min nicht", () => {
    expect(capacityWarning("Beton", cement(160), 160)).toBeUndefined();
    expect(capacityWarning("Beton", cement(160), 10)).toBeUndefined();
    expect(capacityWarning("Beton", cement(160), 0)).toBeUndefined();
    expect(capacityWarning("Beton", undefined, 900)).toBeUndefined();
    const warning = capacityWarning("Werk Beton", cement(160), 900);
    expect(warning).toContain("nur noch 160 Stk./min frei");
    expect(warning).toContain("geplant sind 900 Stk./min");
    expect(warning).toContain("„Werk Beton“");
    expect(warning).toContain("Du kannst trotzdem planen.");
  });

  it("meldet fehlende freie Kapazität und rechnet m³ in der richtigen Einheit", () => {
    const water = productCapacity(capacityResult(160), wasser);
    expect(capacityWarning("Beton", water, 5)).toContain(
      "keine freie Kapazität mehr",
    );
    expect(capacityWarning("Beton", water, 5)).toContain("5 m³/min");
    expect(capacityWarning("Beton", cement(-20), 1)).toContain(
      "keine freie Kapazität mehr",
    );
  });
});

async function mount(rows: PlanWerkInput[], cementFree = 160) {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  client.setQueryData(werkeKey, [
    werk(4, "Werk Beton", "in_betrieb"),
    werk(5, "Stahlwerk", "in_betrieb"),
  ]);
  client.setQueryData(werkRecipeKey(4), recipe(4));
  client.setQueryData(capacityKey, capacityResult(cementFree));
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const changes: PlanWerkInput[][] = [];
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <WerkFields titleId="t" rows={rows} onChange={(r) => changes.push(r)} />
      </QueryClientProvider>,
    );
  });
  return {
    container,
    changes,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe("Werk-Eingänge im Formular", () => {
  it("zeigt freie Kapazität und warnt bei Überschreitung, ohne zu blockieren", async () => {
    const ok = await mount([
      { werkId: 4, itemId: "Desc_Cement_C", perMinute: 100 },
    ]);
    expect(ok.container.textContent).toContain(
      "Freie Kapazität für Beton: 160 Stk./min von 160 Stk./min",
    );
    expect(ok.container.querySelector('[role="status"]')).toBeNull();
    ok.unmount();

    const over = await mount([
      { werkId: 4, itemId: "Desc_Cement_C", perMinute: 900 },
    ]);
    const warning = over.container.querySelector('[role="status"]');
    expect(warning?.textContent).toContain("nur noch 160 Stk./min frei");
    expect(warning?.textContent).toContain("geplant sind 900 Stk./min");
    expect(warning?.textContent).toContain("„Werk Beton“");
    expect(warning?.textContent).toContain("Du kannst trotzdem planen.");
    over.unmount();
  });

  it("zeigt Werk und Produkt der Zeile und legt neue Zeilen leer an", async () => {
    const view = await mount([
      { werkId: 4, itemId: "Desc_Cement_C", perMinute: 30 },
    ]);
    const boxes = [...view.container.querySelectorAll('[role="combobox"]')];
    expect(boxes.map((box) => box.textContent)).toEqual([
      "Werk Beton",
      "Beton",
    ]);
    const add = [...view.container.querySelectorAll("button")].find(
      (button) => button.textContent === "Werk-Eingang hinzufügen",
    );
    act(() => add?.click());
    expect(view.changes.at(-1)).toEqual([
      { werkId: 4, itemId: "Desc_Cement_C", perMinute: 30 },
      { werkId: 0, itemId: "", perMinute: 0 },
    ]);
    const remove = view.container.querySelector<HTMLButtonElement>(
      '[aria-label="Werk-Eingang 1 entfernen"]',
    );
    act(() => remove?.click());
    expect(view.changes.at(-1)).toEqual([]);
    view.unmount();
  });
});
