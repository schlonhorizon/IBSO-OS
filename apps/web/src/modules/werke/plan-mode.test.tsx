// @vitest-environment jsdom
import type { WerkRecipe } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../ui";
import { werkeKeys } from "./api";
import { ProductPicker } from "./items";
import { RecipePanels } from "./recipe-section";

const simple: WerkRecipe = {
  werkId: 1,
  mode: "simple",
  plan: null,
  power: { consumptionMw: 45, generationMw: 0 },
  inputs: [
    {
      id: 1,
      product: "Desc_OreIron_C",
      productName: "Eisenerz",
      unit: "items",
      rate: 120,
    },
  ],
  deliveries: [],
  outputs: [
    {
      id: 2,
      product: "Desc_IronIngot_C",
      productName: "Eisenbarren",
      unit: "items",
      rate: 480,
      byproduct: false,
      reserve: 0,
      planned: 0,
      free: 480,
      status: "ok",
      deliveries: [],
    },
  ],
  orphanDeliveries: [],
};

const plan: WerkRecipe = {
  ...simple,
  mode: "plan",
  plan: {
    id: 7,
    title: "Eisenlinie",
    syncedAt: "2026-12-05T10:00:00.000Z",
    stages: [
      {
        machine: "Desc_SmelterMk1_C",
        machineName: "Schmelzer",
        count: 4,
        recipe: "Recipe_IngotIron_C",
        recipeName: "Eisenbarren",
        clockPercent: 100,
      },
      {
        machine: "Desc_ConstructorMk1_C",
        machineName: "Konstruktor",
        count: 2,
        recipe: "Recipe_IronPlate_C",
        recipeName: "Eisenplatte",
        clockPercent: 150,
      },
    ],
  },
};

let container: HTMLDivElement;
let root: Root;
let current: WerkRecipe;
const requests: string[] = [];

function respond(body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  requests.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : undefined;
      const method = init?.method ?? request?.method ?? "GET";
      const url = request?.url ?? String(input);
      requests.push(`${method} ${new URL(url, "http://x").pathname}`);
      if (method === "PUT") current = { ...current, mode: "plan" };
      if (method === "DELETE")
        current = { ...current, mode: "simple", plan: null };
      return respond(current);
    }),
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

function render(recipe: WerkRecipe) {
  current = recipe;
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Number.POSITIVE_INFINITY } },
  });
  client.setQueryData(werkeKeys.recipe(1), recipe);
  act(() => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <RecipePanels werkId={1} />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
}

const labels = () =>
  [...container.querySelectorAll("button")].map(
    (button) => button.getAttribute("aria-label") ?? button.textContent ?? "",
  );

function mode(label: string) {
  const item = [...container.querySelectorAll('[role="radio"]')].find(
    (entry) => entry.textContent === label,
  );
  if (!item) throw new Error(`Modus ${label} fehlt.`);
  return item as HTMLElement;
}

async function click(element: Element) {
  await act(async () => {
    (element as HTMLElement).click();
  });
}

describe("Rezept-Modus", () => {
  it("zeigt im einfachen Modus den Umschalter, Bearbeitungsknöpfe und Produktsymbole", () => {
    render(simple);
    expect(mode("Einfach").getAttribute("aria-checked")).toBe("true");
    expect(mode("Detailplanung").getAttribute("aria-checked")).toBe("false");
    expect(labels()).toContain("Rohstoff hinzufügen");
    expect(labels()).toContain("Ausgang hinzufügen");
    expect(labels()).toContain("Strom ändern");
    expect(labels()).toContain("Lieferung anlegen");
    expect(labels()).toContain("Eisenerz ändern");
    expect(container.textContent).not.toContain("Im Fabrikplaner");
    const icons = [...container.querySelectorAll("img")].map((image) =>
      image.getAttribute("alt"),
    );
    expect(icons).toContain("Symbol für Eisenerz");
    expect(icons).toContain("Symbol für Eisenbarren");
    expect(
      container
        .querySelector('img[alt="Symbol für Eisenerz"]')
        ?.getAttribute("src"),
    ).toBe("/planer/Desc_OreIron_C.webp");
  });

  it("zeigt in der Detailplanung Stufen, nur lesbare Positionen und den Planer-Link", () => {
    render(plan);
    expect(mode("Detailplanung").getAttribute("aria-checked")).toBe("true");
    const text = container.textContent ?? "";
    expect(text).toContain("Eisenlinie");
    expect(text).toContain("4 × Schmelzer");
    expect(text).toContain("2 × Konstruktor");
    expect(text).toContain("Eisenplatte");
    expect(text).toContain("Takt 100 %");
    expect(text).toContain("Takt 150 %");
    expect(text.match(/Übertaktet/g)).toHaveLength(1);
    // Positionen und Strom bleiben sichtbar, sind aber nicht bearbeitbar.
    expect(text).toContain("Eisenerz");
    expect(text).toContain("120 Stück/min");
    expect(text).toContain("45 MW");
    for (const hidden of [
      "Rohstoff hinzufügen",
      "Ausgang hinzufügen",
      "Strom ändern",
      "Lieferung anlegen",
      "Eisenerz ändern",
      "Eisenerz entfernen",
    ]) {
      expect(labels()).not.toContain(hidden);
    }
    const link = container.querySelector("a[href^='/planer']");
    expect(link?.textContent).toBe("Im Fabrikplaner öffnen");
    expect(link?.getAttribute("href")).toBe("/planer?werk=1&plan=7");
  });

  it("bietet ohne Planung „Im Fabrikplaner planen“ an", () => {
    render({ ...plan, plan: null });
    const link = container.querySelector("a[href^='/planer']");
    expect(link?.textContent).toBe("Im Fabrikplaner planen");
    expect(link?.getAttribute("href")).toBe("/planer?werk=1");
    expect(container.textContent).toContain("Noch keine Planung angehängt");
  });

  it("schaltet von Einfach auf Detailplanung ohne Rückfrage", async () => {
    render(simple);
    await click(mode("Detailplanung"));
    expect(requests[0]).toBe("PUT /api/werke/1/modus");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(mode("Detailplanung").getAttribute("aria-checked")).toBe("true");
  });

  it("fragt vor dem Lösen der Planung nach und behält bei Abbruch alles bei", async () => {
    render(plan);
    await click(mode("Einfach"));
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain("Verknüpfung mit der Planung lösen?");
    expect(dialog?.textContent).toContain("bleiben als einfaches Rezept");
    expect(requests).toEqual([]);
    const cancel = [...(dialog?.querySelectorAll("button") ?? [])].find(
      (button) => button.textContent === "Abbrechen",
    );
    if (!cancel) throw new Error("Abbrechen fehlt.");
    await click(cancel);
    expect(requests).toEqual([]);
    expect(mode("Detailplanung").getAttribute("aria-checked")).toBe("true");
  });

  it("löst nach Bestätigung die Verknüpfung und macht das Rezept wieder bearbeitbar", async () => {
    render(plan);
    await click(mode("Einfach"));
    const confirm = [
      ...(document.body.querySelectorAll('[role="dialog"] button') ?? []),
    ].find((button) => button.textContent === "Verknüpfung lösen");
    if (!confirm) throw new Error("Bestätigung fehlt.");
    await click(confirm);
    expect(requests[0]).toBe("DELETE /api/werke/1/plan");
    expect(mode("Einfach").getAttribute("aria-checked")).toBe("true");
    expect(labels()).toContain("Rohstoff hinzufügen");
    expect(container.textContent).not.toContain("Im Fabrikplaner");
  });
});

describe("Produktauswahl", () => {
  function pick(onChange = vi.fn()) {
    act(() => {
      root.render(<ProductPicker value="" onChange={onChange} />);
    });
    return onChange;
  }

  function search(text: string) {
    const input = document.body.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;
    act(() => {
      setter?.call(input, text);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }

  const rows = () =>
    [...document.body.querySelectorAll("li button")].map((button) =>
      button.getAttribute("aria-label"),
    );

  it("zeigt Bilder, sucht nach dem deutschen Namen und gruppiert nach Einheit", () => {
    pick();
    const trigger = container.querySelector("button") as HTMLButtonElement;
    expect(trigger.textContent).toBe("Produkt wählen");
    act(() => trigger.click());
    expect(document.body.querySelectorAll("li img").length).toBeGreaterThan(20);
    expect(
      [...document.body.querySelectorAll("h3")].map(
        (entry) => entry.textContent,
      ),
    ).toEqual(["Stückgut", "Flüssigkeiten und Gase"]);

    search("eisenerz");
    expect(rows()).toEqual(["Eisenerz"]);
    search("WASSER");
    expect(rows()).toContain("Wasser");
    search("gibtesnicht");
    expect(rows()).toEqual([]);
    expect(document.body.textContent).toContain("Keine passenden Produkte.");
  });

  it("wählt per Tastatur: Pfeil nach unten, Enter bestätigt den ersten Treffer", () => {
    const onChange = pick();
    act(() => (container.querySelector("button") as HTMLButtonElement).click());
    search("eisenerz");
    const input = document.body.querySelector(
      'input[type="search"]',
    ) as HTMLInputElement;
    act(() => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    expect(onChange).toHaveBeenCalledWith("Desc_OreIron_C");
  });
});
