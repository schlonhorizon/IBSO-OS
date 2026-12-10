import { describe, expect, it } from "vitest";
import {
  type CapacityDelivery,
  type CapacityPosition,
  type CapacityWerk,
  computeCapacity,
  outputBalance,
} from "./capacity.ts";

function werk(
  id: number,
  name: string,
  extra: Partial<CapacityWerk> = {},
): CapacityWerk {
  return {
    id,
    name,
    status: "in_betrieb",
    archived: false,
    consumptionMw: 0,
    generationMw: 0,
    ...extra,
  };
}

const output = (
  werkId: number,
  product: string,
  rate: number,
  reserve = 0,
): CapacityPosition => ({ werkId, kind: "output", product, rate, reserve });
const delivery = (
  id: number,
  fromWerkId: number,
  toWerkId: number,
  product: string,
  rate: number,
): CapacityDelivery => ({ id, fromWerkId, toWerkId, product, rate });

const beton = werk(1, "Betonwerk");
const stahl = werk(2, "Stahlwerk");

function productOf(
  result: ReturnType<typeof computeCapacity>,
  product: string,
) {
  const entry = result.products.find((item) => item.product === product);
  if (!entry) throw new Error(`Produkt ${product} fehlt.`);
  return entry;
}

describe("Kapazitätsberechnung", () => {
  it("Beton 480/min, Stahlwerk bezieht 160/min: frei 320, ok", () => {
    const result = computeCapacity({
      werke: [beton, stahl],
      positions: [output(1, "Beton", 480)],
      deliveries: [delivery(1, 1, 2, "Beton", 160)],
      includePlanned: false,
    });
    expect(productOf(result, "Beton")).toEqual({
      product: "Beton",
      produced: 480,
      planned: 160,
      reserve: 0,
      free: 320,
      status: "ok",
    });
  });

  it("Lieferung 600/min bei 480/min Produktion: überbucht", () => {
    const result = computeCapacity({
      werke: [beton, stahl],
      positions: [output(1, "Beton", 480)],
      deliveries: [delivery(1, 1, 2, "Beton", 600)],
      includePlanned: false,
    });
    expect(productOf(result, "Beton")).toMatchObject({
      planned: 600,
      free: -120,
      status: "ueberbucht",
    });
  });

  it("Reserve 200 und Lieferung 300 bei 480/min: Reserve angegriffen", () => {
    const result = computeCapacity({
      werke: [beton, stahl],
      positions: [output(1, "Beton", 480, 200)],
      deliveries: [delivery(1, 1, 2, "Beton", 300)],
      includePlanned: false,
    });
    expect(productOf(result, "Beton")).toMatchObject({
      reserve: 200,
      free: -20,
      status: "reserve",
    });
  });

  it("Lieferungen genau bis zur Reserve sind noch in Ordnung", () => {
    const result = computeCapacity({
      werke: [beton, stahl],
      positions: [output(1, "Beton", 480, 200)],
      deliveries: [delivery(1, 1, 2, "Beton", 280)],
      includePlanned: false,
    });
    expect(productOf(result, "Beton")).toMatchObject({
      free: 0,
      status: "ok",
    });
  });

  it("fasst mehrere Werke mit gleichem Produkt zusammen, Nebenprodukte inklusive", () => {
    const result = computeCapacity({
      werke: [beton, stahl, werk(3, "Raffinerie")],
      positions: [
        output(1, "Wasser", 100),
        output(3, "Wasser", 50, 10),
        output(3, "Kunststoff", 30),
      ],
      deliveries: [
        delivery(1, 1, 2, "Wasser", 40),
        delivery(2, 3, 2, "Wasser", 20),
        delivery(3, 3, 1, "Kunststoff", 5),
      ],
      includePlanned: false,
    });
    expect(productOf(result, "Wasser")).toMatchObject({
      produced: 150,
      planned: 60,
      reserve: 10,
      free: 80,
      status: "ok",
    });
    expect(productOf(result, "Kunststoff")).toMatchObject({ free: 25 });
  });

  it("Kraftwerk 300 MW, Werke verbrauchen 250 MW: frei 50 MW", () => {
    const result = computeCapacity({
      werke: [
        werk(1, "Kraftwerk", { generationMw: 300 }),
        werk(2, "A", { consumptionMw: 100 }),
        werk(3, "B", { consumptionMw: 150 }),
      ],
      positions: [],
      deliveries: [],
      includePlanned: false,
    });
    expect(result.power).toEqual({
      generatedMw: 300,
      consumedMw: 250,
      freeMw: 50,
    });
  });

  it("zählt standardmäßig nur Werke in Betrieb, optional auch geplante und im Bau", () => {
    const werke = [
      beton,
      werk(2, "Geplant", { status: "geplant", consumptionMw: 40 }),
      werk(3, "Im Bau", {
        status: "im_bau",
        generationMw: 100,
        consumptionMw: 10,
      }),
      werk(4, "Alt", { status: "stillgelegt", generationMw: 999 }),
      werk(5, "Archiv", { archived: true, generationMw: 999 }),
    ];
    const positions = [
      output(1, "Beton", 100),
      output(2, "Beton", 50),
      output(4, "Beton", 500),
      output(5, "Beton", 500),
    ];
    const base = { werke, positions, deliveries: [] };
    const standard = computeCapacity({ ...base, includePlanned: false });
    expect(productOf(standard, "Beton").produced).toBe(100);
    expect(standard.power).toEqual({
      generatedMw: 0,
      consumedMw: 0,
      freeMw: 0,
    });
    const plan = computeCapacity({ ...base, includePlanned: true });
    expect(productOf(plan, "Beton").produced).toBe(150);
    expect(plan.power).toEqual({
      generatedMw: 100,
      consumedMw: 50,
      freeMw: 50,
    });
  });

  it("Stilllegung des Lieferanten lässt den Empfänger unterversorgt erscheinen", () => {
    const input = {
      positions: [output(1, "Beton", 480)],
      deliveries: [delivery(1, 1, 2, "Beton", 160)],
      includePlanned: false,
    };
    expect(
      computeCapacity({ ...input, werke: [beton, stahl] }).undersupplied,
    ).toEqual([]);

    const stillgelegt = computeCapacity({
      ...input,
      werke: [{ ...beton, status: "stillgelegt" }, stahl],
    });
    expect(stillgelegt.undersupplied).toEqual([
      {
        werkId: 2,
        missing: [
          {
            fromWerkId: 1,
            product: "Beton",
            rate: 160,
            reason: "stillgelegt",
          },
        ],
      },
    ]);
    // Der stillgelegte Lieferant bindet und erzeugt nichts mehr.
    expect(stillgelegt.products).toEqual([]);

    const archived = computeCapacity({
      ...input,
      werke: [{ ...beton, archived: true }, stahl],
    });
    expect(archived.undersupplied[0]?.missing[0]?.reason).toBe("archiviert");
  });

  it("meldet einen noch nicht laufenden Lieferanten nur im Standardmodus", () => {
    const input = {
      werke: [{ ...beton, status: "im_bau" as const }, stahl],
      positions: [output(1, "Beton", 480)],
      deliveries: [delivery(1, 1, 2, "Beton", 160)],
    };
    expect(
      computeCapacity({ ...input, includePlanned: false }).undersupplied[0]
        ?.missing[0]?.reason,
    ).toBe("nicht_in_betrieb");
    expect(
      computeCapacity({ ...input, includePlanned: true }).undersupplied,
    ).toEqual([]);
  });

  it("zählt Lieferungen nicht, wenn der Empfänger nicht mitzählt", () => {
    const result = computeCapacity({
      werke: [beton, { ...stahl, status: "stillgelegt" }],
      positions: [output(1, "Beton", 480)],
      deliveries: [delivery(1, 1, 2, "Beton", 160)],
      includePlanned: false,
    });
    expect(productOf(result, "Beton").planned).toBe(0);
    expect(result.undersupplied).toEqual([]);
  });

  it("rundet Gleitkomma-Rauschen weg", () => {
    const result = computeCapacity({
      werke: [beton, stahl],
      positions: [output(1, "Wasser", 0.3)],
      deliveries: [
        delivery(1, 1, 2, "Wasser", 0.1),
        delivery(2, 1, 2, "Wasser", 0.2),
      ],
      includePlanned: false,
    });
    expect(productOf(result, "Wasser")).toMatchObject({
      planned: 0.3,
      free: 0,
      status: "ok",
    });
  });
});

describe("Bilanz eines Ausgangs", () => {
  it("gilt je Werk und Produkt und ignoriert den Werkstatus", () => {
    const positions = [output(1, "Beton", 480, 200), output(2, "Beton", 10)];
    const deliveries = [
      delivery(1, 1, 3, "Beton", 100),
      delivery(2, 1, 4, "Beton", 200),
      delivery(3, 2, 3, "Beton", 10),
    ];
    expect(outputBalance(positions, deliveries, 1, "Beton")).toMatchObject({
      produced: 480,
      planned: 300,
      free: -20,
      status: "reserve",
    });
    expect(outputBalance(positions, deliveries, 2, "Beton").status).toBe("ok");
  });

  it("wertet ein nicht erzeugtes Produkt als überbucht", () => {
    expect(
      outputBalance([], [delivery(1, 1, 2, "Beton", 5)], 1, "Beton"),
    ).toMatchObject({ produced: 0, planned: 5, status: "ueberbucht" });
  });
});
