import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

/**
 * Messtests der Abstandsskala (docs/ARCHITECTURE.md §10) für Hub, Werke,
 * Normen und Spielstand bei 1280 und 390 px. Die Testdaten sind klein und
 * synthetisch; es werden keine Produktivdaten verwendet.
 */
test.use({
  httpCredentials: {
    username: "ibso-e2e",
    password: process.env.IBSO_E2E_BROWSER_PASSWORD ?? "",
  },
});

const viewports = [
  { name: "1280", width: 1280, height: 900 },
  { name: "390", width: 390, height: 844 },
];
const shots = process.env.IBSO_E2E_SHOTS;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

async function boxes(page: Page, selector: string): Promise<Box[]> {
  return page.locator(selector).evaluateAll((nodes) =>
    nodes
      .map((node) => node.getBoundingClientRect())
      .filter((rect) => rect.width > 0)
      .map((rect) => ({
        left: rect.left + window.scrollX,
        right: rect.right + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
      })),
  );
}

async function tokenPx(page: Page, name: string): Promise<number> {
  return page.evaluate(
    (token) =>
      Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue(token),
      ),
    name,
  );
}

/** Waagerechte und senkrechte Lücken eines Rasters; leer, wenn es keine gibt. */
function gridGaps(items: Box[]): { across: number[]; down: number[] } {
  const rows: Box[][] = [];
  for (const box of [...items].sort((a, b) => a.top - b.top)) {
    const row = rows.find((entry) => Math.abs(entry[0].top - box.top) <= 1);
    if (row) row.push(box);
    else rows.push([box]);
  }
  const across: number[] = [];
  for (const row of rows) {
    const sorted = [...row].sort((a, b) => a.left - b.left);
    for (const [index, box] of sorted.entries()) {
      const next = sorted[index + 1];
      if (next) across.push(next.left - box.right);
    }
  }
  const down: number[] = [];
  for (const [index, row] of rows.entries()) {
    const next = rows[index + 1];
    if (next) {
      down.push(
        Math.min(...next.map((box) => box.top)) -
          Math.max(...row.map((box) => box.bottom)),
      );
    }
  }
  return { across, down };
}

function expectEqualWithin1(values: number[], label: string) {
  for (const value of values) {
    expect(
      Math.abs(value - values[0]),
      `${label}: ${values.join(", ")}`,
    ).toBeLessThanOrEqual(1);
  }
}

/** Lücken im Raster sind überall gleich und entsprechen dem Sollwert. */
async function expectGridGap(
  page: Page,
  selector: string,
  expected: number,
  label: string,
) {
  const items = await boxes(page, selector);
  expect(items.length, `${label}: Elemente`).toBeGreaterThan(1);
  const { across, down } = gridGaps(items);
  const gaps = [...across, ...down];
  expect(gaps.length, `${label}: Lücken`).toBeGreaterThan(0);
  expectEqualWithin1(gaps, label);
  expect(Math.abs((gaps[0] ?? 0) - expected), label).toBeLessThanOrEqual(1);
}

/** Innenabstand (links, oben, rechts, unten) gleichartiger Karten ist gleich. */
async function expectEqualPadding(page: Page, selector: string, label: string) {
  const paddings = await page.locator(selector).evaluateAll((nodes) =>
    nodes
      .filter((node) => node.getBoundingClientRect().width > 0)
      .map((node) => {
        const style = getComputedStyle(node);
        // Links zählt der Rand mit: Akzentkarten haben einen dickeren Streifen
        // und gleichen ihn im Innenabstand aus (Kante des Inhalts gleich).
        const left =
          Number.parseFloat(style.paddingLeft) +
          Number.parseFloat(style.borderLeftWidth);
        return [
          left,
          ...[style.paddingTop, style.paddingRight, style.paddingBottom].map(
            Number.parseFloat,
          ),
        ];
      }),
  );
  expect(paddings.length, `${label}: Karten`).toBeGreaterThan(1);
  for (const padding of paddings) {
    for (const [index, value] of padding.entries()) {
      expect(
        Math.abs(value - (paddings[0]?.[index] ?? 0)),
        `${label}: ${JSON.stringify(paddings)}`,
      ).toBeLessThanOrEqual(1);
    }
  }
}

function syntheticUpload(sessionName: string, savedAt: string, key: string) {
  return {
    fileName: `${sessionName.replaceAll(" ", "-")}.sav`,
    fileHash: key,
    snapshot: {
      sessionName,
      playDurationSeconds: 3600,
      saveDateTime: savedAt,
      phase: null,
      highestPurchasedTier: 0,
      highestAvailableTier: 0,
      hubMilestones: [],
      mamNodes: [],
      alternateRecipes: [],
      hardDriveSchematics: [],
    },
    stats: {
      sinkPoints: [],
      sinkLevels: [],
      machines: {},
      machineRecipes: {},
      powerCircuits: 0,
      powerConsumers: 0,
      dynamicPowerProducers: 0,
      generators: {},
      vehicles: {},
      buildings: {},
      unassignedBuildings: {},
      built: {},
      dismantled: {},
      crafted: {},
      pickedUp: {},
      kills: {},
      nutsConsumed: 0,
      lootedDropPods: 0,
      dropPodsWithLootFlag: 0,
      pendingHardDrives: 0,
      destroyedPickups: 0,
      resourceDeposits: 0,
      emptiedDeposits: 0,
      visitedAreas: [],
      discoveredItems: [],
      researchTrees: [],
      players: [],
      leaderboard: [],
    },
  };
}

async function prepare(page: Page) {
  const login = await page.request.post("/api/auth/login", {
    data: { slug: "grill", pin: process.env.IBSO_E2E_START_PIN ?? "" },
  });
  expect(login.status()).toBe(200);
  // Minimale Testdaten: drei Werke, drei Reihen in drei Hauptgruppen, ein Spielstand.
  for (const name of ["Messwerk A", "Messwerk B", "Messwerk C"]) {
    const response = await page.request.post("/api/werke", {
      data: {
        name: `${name} ${randomBytes(3).toString("hex")}`,
        status: "in_betrieb",
      },
    });
    expect(response.ok(), await response.text()).toBe(true);
  }
  for (const code of [5500, 6500, 7500]) {
    const response = await page.request.post("/api/normen/series", {
      data: { code, title: `Messreihe ${code}` },
    });
    expect([201, 409]).toContain(response.status());
  }
  const save = await page.request.post("/api/spielstand/saves", {
    data: syntheticUpload(
      "Messstand",
      "2029-01-01T12:00:00.000Z",
      randomBytes(32).toString("hex"),
    ),
  });
  expect(save.status(), await save.text()).toBeLessThan(300);
  await page.addInitScript(() => {
    sessionStorage.setItem("ibso.booted", "1");
    localStorage.setItem("ibso.tafeln", "off");
  });
}

async function shot(page: Page, name: string, width: number) {
  if (!shots) return;
  mkdirSync(shots, { recursive: true });
  await page.screenshot({
    path: `${shots}/${name}-${width}.png`,
    fullPage: true,
  });
}

// Die Seite setzt beide Breiten selbst, der Handy-Lauf würde nur wiederholen.
test.skip(({ isMobile }) => isMobile, "Breiten werden im Test gesetzt.");

test("Abstände: Hub", async ({ page }) => {
  await prepare(page);
  for (const { name, width, height } of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator("[data-hub-card]").first()).toBeVisible();
    const space1 = await tokenPx(page, "--space-1");
    const space2 = await tokenPx(page, "--space-2");
    const space3 = await tokenPx(page, "--space-3");
    await expectGridGap(
      page,
      "a[data-hub-tile]",
      space2,
      `Hub-Kacheln ${name}`,
    );
    await expectGridGap(
      page,
      'section[aria-labelledby="hub-widgets"] [data-hub-widget]',
      space3,
      `Hub-Karten ${name}`,
    );
    await expectEqualPadding(page, "[data-hub-card]", `Hub-Karten ${name}`);
    // Überschrift der Abschnitte bis zur ersten Karte: 8 px (Skala).
    const heading = await page
      .locator("#hub-widgets")
      .evaluate((node) => node.getBoundingClientRect().bottom);
    const firstCard = await page
      .locator('section[aria-labelledby="hub-widgets"] [data-hub-widget]')
      .first()
      .evaluate((node) => node.getBoundingClientRect().top);
    expect(Math.abs(firstCard - heading - space1)).toBeLessThanOrEqual(1);
    await shot(page, "hub", width);
  }
});

test("Abstände: Werke-Übersicht und Werksregister im Hub", async ({ page }) => {
  await prepare(page);
  for (const { name, width, height } of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/werke");
    const tiles = 'ul[aria-label="Werke als Kacheln"] a';
    await expect(page.locator(tiles).first()).toBeVisible();
    const space2 = await tokenPx(page, "--space-2");
    await expectGridGap(page, tiles, space2, `Werke-Kacheln ${name}`);
    await expectEqualPadding(page, tiles, `Werke-Kacheln ${name}`);
    await shot(page, "werke", width);

    // Werksregister im Hub: Inhalt beginnt an der Innenkante der Karte,
    // wie bei den anderen Karten.
    await page.goto("/");
    const cards = page.locator("[data-hub-card]");
    await expect(cards.first()).toBeVisible();
    await expect(
      page.locator('[data-hub-widget="werke"] [data-hub-card]'),
    ).toBeVisible();
    const edges = await cards.evaluateAll((nodes) =>
      nodes.map((node) => {
        const rect = node.getBoundingClientRect();
        const inner = rect.left;
        // Elemente unterhalb der Kopfzeile: Textknoten und Kästen.
        const lefts: number[] = [];
        for (const element of [...node.children].slice(1)) {
          for (const child of [
            element,
            ...element.querySelectorAll("*"),
          ] as HTMLElement[]) {
            const own = [...child.childNodes].some(
              (part) => part.nodeType === 3 && part.textContent?.trim(),
            );
            if (own) {
              const range = document.createRange();
              range.selectNodeContents(child);
              lefts.push(range.getBoundingClientRect().left);
            }
          }
          lefts.push(element.getBoundingClientRect().left);
        }
        return {
          card: node
            .closest("[data-hub-widget]")
            ?.getAttribute("data-hub-widget"),
          offset: Math.min(...lefts) - inner,
        };
      }),
    );
    for (const edge of edges) {
      expect(
        Math.abs(edge.offset - (edges[0]?.offset ?? 0)),
        `Innenkante ${edge.card} ${name}: ${JSON.stringify(edges)}`,
      ).toBeLessThanOrEqual(1);
    }
  }
});

test("Abstände: Normen-Übersicht", async ({ page }) => {
  await prepare(page);
  for (const { name, width, height } of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/normen");
    const tiles = 'a[href^="/verzeichnis?reihe="]';
    await expect(page.locator(tiles).first()).toBeVisible();
    const space2 = await tokenPx(page, "--space-2");
    // Kacheln einer Hauptgruppe stehen mit 16 px Lücke untereinander.
    const groups = await page.locator(tiles).evaluateAll((nodes) => {
      const byParent = new Map<Element, DOMRect[]>();
      for (const node of nodes) {
        const parent = node.parentElement as Element;
        const list = byParent.get(parent) ?? [];
        list.push(node.getBoundingClientRect());
        byParent.set(parent, list);
      }
      return [...byParent.values()].map((rects) =>
        rects.map((rect) => ({
          left: rect.left,
          right: rect.right,
          top: rect.top + window.scrollY,
          bottom: rect.bottom + window.scrollY,
        })),
      );
    });
    const downGaps = groups.flatMap((group) => gridGaps(group).down);
    expect(downGaps.length).toBeGreaterThan(0);
    expectEqualWithin1(downGaps, `Normen-Kacheln ${name}`);
    expect(Math.abs((downGaps[0] ?? 0) - space2)).toBeLessThanOrEqual(1);
    await expectEqualPadding(page, tiles, `Normen-Kacheln ${name}`);
    await shot(page, "normen", width);
  }
});

test("Abstände: Spielstand", async ({ page }) => {
  await prepare(page);
  for (const { name, width, height } of viewports) {
    await page.setViewportSize({ width, height });
    await page.goto("/spielstand");
    const hub = page.getByRole("heading", { name: "Raumaufzug und HUB" });
    const sink = page.getByRole("heading", { name: "AWESOME Sink" });
    await expect(hub).toBeVisible();
    const space2 = await tokenPx(page, "--space-2");
    const space3 = await tokenPx(page, "--space-3");
    const want = width >= 640 ? space3 : space2;
    const panels = page.locator("main section").filter({ has: hub });
    const sinkPanels = page.locator("main section").filter({ has: sink });
    // Beide Karten tragen den Innenabstand der Skala.
    for (const panel of [panels.last(), sinkPanels.last()]) {
      const padding = await panel.evaluate((node) =>
        Number.parseFloat(getComputedStyle(node).paddingLeft),
      );
      expect(
        Math.abs(padding - want),
        `Innenabstand ${name}`,
      ).toBeLessThanOrEqual(1);
    }
    const pair = [
      ...(await boxes(
        page,
        "main section:has(h2:text-is('Raumaufzug und HUB'))",
      )),
      ...(await boxes(page, "main section:has(h2:text-is('AWESOME Sink'))")),
    ];
    expect(pair.length).toBeGreaterThanOrEqual(2);
    const { across, down } = gridGaps(pair.slice(-2));
    for (const gap of [...across, ...down]) {
      expect(
        Math.abs(gap - space3),
        `Spielstand-Karten ${name}`,
      ).toBeLessThanOrEqual(1);
    }
    await shot(page, "spielstand", width);
  }
});
