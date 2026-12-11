// @vitest-environment jsdom
import type { CapacityResult, ContributedTafel } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  TafelSlotProvider,
  useTafelContributions,
} from "../../core/tafel-slot";
import { manifest } from "./index";
import {
  buildWerkeTafeln,
  largestFreeOffer,
  WerkeTafelProvider,
} from "./info-tafeln";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Product = CapacityResult["products"][number];

const ref = (id: number, name: string) => ({
  id,
  name,
  status: "in_betrieb" as const,
  archived: false,
});

function product(
  key: string,
  name: string,
  producers: Product["producers"],
  deliveries: Product["deliveries"] = [],
): Product {
  const produced = producers.reduce((sum, p) => sum + p.rate, 0);
  const planned = deliveries.reduce((sum, d) => sum + d.rate, 0);
  const reserve = producers.reduce((sum, p) => sum + p.reserve, 0);
  return {
    product: key,
    productName: name,
    unit: "items",
    produced,
    planned,
    reserve,
    free: produced - planned - reserve,
    status: "ok",
    producers,
    deliveries,
  };
}

const capacity = (
  products: Product[],
  power = { generatedMw: 100, consumedMw: 40, freeMw: 60 },
): CapacityResult => ({
  includePlanned: false,
  products,
  power,
  undersupplied: [],
});

const NOW = Date.parse("2026-12-11T12:00:00.000Z");
const hoursAgo = (hours: number) =>
  new Date(NOW - hours * 3_600_000).toISOString();

const commissioning = (hours: number, werkId = 7) => ({
  werkId,
  werkName: "Betonwerk",
  employeeName: "Tom Grill",
  at: hoursAgo(hours),
});

// Spiegelt die Prüfung des Tafeln-Moduls: sichtbar, solange `expiresAt` in der Zukunft liegt.
const isActive = (entry: { expiresAt?: string }, nowMs: number) =>
  entry.expiresAt !== undefined && Date.parse(entry.expiresAt) > nowMs;

const byId = (entries: ReturnType<typeof buildWerkeTafeln>, id: string) =>
  entries.find((entry) => entry.id === id);
const wording = (entry?: { title: string; text?: string }) =>
  [entry?.title, entry?.text].filter(Boolean).join(" ");

describe("Werke-Tafel „Stromlage“", () => {
  it("zeigt die freie Leistung im festen Wortlaut", () => {
    const entries = buildWerkeTafeln({
      capacity: capacity([]),
      commissionings: [],
      nowMs: NOW,
    });
    const tafel = byId(entries, "werke:stromlage");
    expect(tafel?.format).toBe("m");
    expect(tafel?.tone).not.toBe("alert");
    expect(wording(tafel)).toBe(
      "Freie Leistung: 60 MW. Verbrauchen Sie verantwortungsvoll.",
    );
  });

  it("wechselt bei Unterdeckung auf Ton alert und den Warntext", () => {
    const entries = buildWerkeTafeln({
      capacity: capacity([], { generatedMw: 10, consumedMw: 25, freeMw: -15 }),
      commissionings: [],
      nowMs: NOW,
    });
    const tafel = byId(entries, "werke:stromlage");
    expect(tafel?.tone).toBe("alert");
    expect(wording(tafel)).toBe("Unterdeckung. Bitte Licht ausschalten.");
  });

  it("fehlt ohne Werke und ohne Daten", () => {
    const empty = capacity([], { generatedMw: 0, consumedMw: 0, freeMw: 0 });
    expect(
      byId(
        buildWerkeTafeln({ capacity: empty, commissionings: [], nowMs: NOW }),
        "werke:stromlage",
      ),
    ).toBeUndefined();
    expect(
      buildWerkeTafeln({
        capacity: undefined,
        commissionings: undefined,
        nowMs: NOW,
      }),
    ).toEqual([]);
  });
});

describe("Werke-Tafel „Freie Kapazität“", () => {
  const beton = product("beton", "Beton", [
    { werk: ref(1, "Betonwerk"), rate: 480, reserve: 20 },
    { werk: ref(2, "Kieswerk"), rate: 300, reserve: 0 },
  ]);

  it("wählt das Werk mit der größten freien Menge, verplante Mengen abgezogen", () => {
    const withDelivery = product("beton", "Beton", beton.producers, [
      { from: ref(1, "Betonwerk"), to: ref(3, "Turm"), rate: 400 },
    ]);
    const offer = largestFreeOffer([withDelivery]);
    // Betonwerk: 480 − 20 − 400 = 60, Kieswerk: 300 frei.
    expect(offer).toMatchObject({ werkId: 2, werkName: "Kieswerk", free: 300 });
  });

  it("nutzt den festen Wortlaut samt Link zum Werk", () => {
    const entries = buildWerkeTafeln({
      capacity: capacity([beton]),
      commissionings: [],
      nowMs: NOW,
    });
    const tafel = byId(entries, "werke:freie-kapazitaet");
    expect(tafel?.format).toBe("l");
    expect(tafel?.href).toBe("/werke/1");
    expect(wording(tafel)).toBe(
      "Werk Betonwerk hat noch 460 Beton pro Minute frei. Jetzt buchen. Besichtigung nach Absprache.",
    );
  });

  it("legt bei langem Namen den ganzen Satz in den Text", () => {
    const long = product("beton", "Beton", [
      { werk: ref(1, "Gewaltig Langes Betonwerk Nord"), rate: 50, reserve: 0 },
    ]);
    const tafel = byId(
      buildWerkeTafeln({
        capacity: capacity([long]),
        commissionings: [],
        nowMs: NOW,
      }),
      "werke:freie-kapazitaet",
    );
    expect(tafel?.text).toBe(
      "Werk Gewaltig Langes Betonwerk Nord hat noch 50 Beton pro Minute frei. Jetzt buchen. Besichtigung nach Absprache.",
    );
  });

  it("fehlt, wenn nichts frei ist oder es keine Werke gibt", () => {
    const full = product(
      "beton",
      "Beton",
      [{ werk: ref(1, "Betonwerk"), rate: 100, reserve: 0 }],
      [{ from: ref(1, "Betonwerk"), to: ref(2, "Turm"), rate: 100 }],
    );
    for (const products of [[full], []]) {
      expect(
        byId(
          buildWerkeTafeln({
            capacity: capacity(products),
            commissionings: [],
            nowMs: NOW,
          }),
          "werke:freie-kapazitaet",
        ),
      ).toBeUndefined();
    }
  });
});

describe("Werke-Tafel „Neu in Betrieb“", () => {
  const build = (hours: number) =>
    buildWerkeTafeln({
      capacity: undefined,
      commissionings: [commissioning(hours)],
      nowMs: NOW,
    });

  it("nennt Werk und Mitarbeiter und läuft 48 Stunden nach der Inbetriebnahme ab", () => {
    const [tafel] = build(1);
    expect(tafel?.format).toBe("m");
    expect(tafel?.href).toBe("/werke/7");
    expect(wording(tafel)).toBe(
      "Werk Betonwerk ist in Betrieb. Glückwunsch, Tom Grill.",
    );
    expect(tafel?.expiresAt).toBe(hoursAgo(1 - 48));
    if (!tafel) throw new Error("Tafel fehlt");
    expect(isActive(tafel, NOW)).toBe(true);
    expect(isActive(tafel, NOW + 46.9 * 3_600_000)).toBe(true);
    expect(isActive(tafel, NOW + 47 * 3_600_000)).toBe(false);
  });

  it("zeigt nach Ablauf der 48 Stunden keine Tafel mehr", () => {
    expect(build(47.9)).toHaveLength(1);
    expect(build(48)).toEqual([]);
    expect(build(72)).toEqual([]);
  });

  it("fehlt ohne Inbetriebnahmen", () => {
    expect(
      buildWerkeTafeln({ capacity: undefined, commissionings: [], nowMs: NOW }),
    ).toEqual([]);
  });
});

function Probe({
  onChange,
}: {
  onChange: (v: readonly ContributedTafel[]) => void;
}) {
  onChange(useTafelContributions());
  return null;
}

describe("Anmeldung im Tafel-Slot", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.body.innerHTML = "";
  });

  it("meldet das Modul über den Shell-Provider an", () => {
    expect(manifest.shell?.Provider).toBe(WerkeTafelProvider);
  });

  it("liefert die drei Tafeln aus den Abfragen des Moduls", async () => {
    const power = { generatedMw: 100, consumedMw: 40, freeMw: 60 };
    const result = capacity(
      [
        product("beton", "Beton", [
          { werk: ref(1, "Betonwerk"), rate: 80, reserve: 0 },
        ]),
      ],
      power,
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input instanceof Request ? input.url : input);
        const body = url.includes("inbetriebnahmen")
          ? [{ ...commissioning(0.5) }]
          : result;
        return new Response(JSON.stringify(body), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }),
    );
    let latest: readonly ContributedTafel[] = [];
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const client = new QueryClient();
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <TafelSlotProvider>
            <WerkeTafelProvider>
              <Probe onChange={(value) => (latest = value)} />
            </WerkeTafelProvider>
          </TafelSlotProvider>
        </QueryClientProvider>,
      );
    });
    await vi.waitFor(() => expect(latest).toHaveLength(3));
    expect(latest.map((entry) => entry.id).sort()).toEqual([
      "werke:freie-kapazitaet",
      "werke:inbetrieb:7",
      "werke:stromlage",
    ]);
    act(() => root.unmount());
  });
});
