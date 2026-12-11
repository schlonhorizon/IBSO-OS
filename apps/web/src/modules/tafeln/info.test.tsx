// @vitest-environment jsdom
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  type ContributedInfoTafel,
  type ContributedTafel,
  normalizeTafelInfo,
  type TafelFormat,
  tafelTones,
} from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TafelPreview,
  TafelSlotProvider,
  useRegisterTafelContributions,
} from "../../core/tafel-slot";
import { ToastProvider } from "../../ui";
import { EMPTY_TAFEL_DATA } from "./api";
import {
  buildLaufbandItems,
  buildTafelnByFormat,
  hasTafelEntryData,
  isContributionActive,
  toLaufbandItem,
} from "./catalog";
import { TafelLaufband } from "./components/tafel-laufband";
import { TafelMasten } from "./components/tafel-masten";
import {
  REDUCED_MOTION_QUERY,
  TafelnProvider,
  WIDE_VIEWPORT_QUERY,
} from "./state";

const NOW = new Date("2026-12-11T12:00:00.000Z");
const NOW_MS = NOW.getTime();

function info(
  overrides: Partial<ContributedInfoTafel> = {},
): ContributedInfoTafel {
  return {
    kind: "info",
    id: "teststrom:lage",
    sourceId: "teststrom",
    format: "m",
    tone: "alert",
    title: "Stromlage",
    ...overrides,
  };
}

function mockMatchMedia(options: { wide: boolean; reducedMotion: boolean }) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    configurable: true,
    value: (query: string) => ({
      matches:
        query === WIDE_VIEWPORT_QUERY
          ? options.wide
          : query === REDUCED_MOTION_QUERY
            ? options.reducedMotion
            : false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => true,
      addListener: () => {},
      removeListener: () => {},
    }),
  });
}

/** Ein anderes Modul: meldet nur über den Core-Slot an, ohne `tafeln` zu kennen. */
function TestStromModule({
  entries,
}: {
  entries: readonly ContributedTafel[];
}) {
  const stable = useMemo(() => entries, [entries]);
  useRegisterTafelContributions("teststrom", stable);
  return null;
}

/** Rendert die Kinder erst nach dem ersten Effekt, damit Module vorher anmelden. */
function AfterFirstEffect({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? children : null;
}

function renderWorld(
  container: HTMLElement,
  options: {
    initialContributions?: readonly ContributedTafel[];
    moduleEntries?: readonly ContributedTafel[];
    availableRoutes?: ReadonlySet<string>;
  },
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const root = createRoot(container);
  act(() => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TafelSlotProvider>
              {options.moduleEntries && (
                <TestStromModule entries={options.moduleEntries} />
              )}
              <AfterFirstEffect>
                <TafelnProvider
                  initialData={EMPTY_TAFEL_DATA}
                  initialContributions={options.initialContributions}
                  availableRoutes={options.availableRoutes}
                >
                  <TafelLaufband />
                  <TafelMasten />
                </TafelnProvider>
              </AfterFirstEffect>
            </TafelSlotProvider>
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
  return root;
}

describe("Tafeln: Beitragsart „info“", () => {
  describe("Normalisierung (shared)", () => {
    it("bereinigt Texte, kürzt sie und setzt Format und Ton zurück", () => {
      const result = normalizeTafelInfo({
        id: "  strom:1 ",
        sourceId: "strom",
        format: "xl",
        tone: "regenbogen",
        kicker: "Stromlage\n",
        title: "  Netz stabil  ",
        text: "x".repeat(400),
        value: "98 %",
      });
      expect(result).toMatchObject({
        kind: "info",
        id: "strom:1",
        sourceId: "strom",
        format: "m",
        tone: "neon",
        kicker: "Stromlage",
        title: "Netz stabil",
        value: "98 %",
      });
      expect(result?.text).toHaveLength(160);
    });

    it("übernimmt alle bekannten Töne inklusive alert und alle Formate", () => {
      for (const tone of tafelTones) {
        for (const format of ["s", "m", "l"] as const) {
          expect(
            normalizeTafelInfo({
              id: "a",
              sourceId: "b",
              title: "t",
              tone,
              format,
            }),
          ).toMatchObject({ tone, format });
        }
      }
      expect(tafelTones).toContain("alert");
    });

    it("lässt nur interne Pfade für Link und Foto zu", () => {
      const result = normalizeTafelInfo({
        id: "a",
        sourceId: "b",
        title: "t",
        href: "https://example.org",
        avatar: "//cdn.example.org/x.jpg",
      });
      expect(result).not.toBeNull();
      expect(result).not.toHaveProperty("href");
      expect(result).not.toHaveProperty("avatar");
      expect(
        normalizeTafelInfo({
          id: "a",
          sourceId: "b",
          title: "t",
          href: "/werke",
          avatar: "/team/tom.jpg",
        }),
      ).toMatchObject({ href: "/werke", avatar: "/team/tom.jpg" });
    });

    it("verwirft Beiträge ohne Id, ohne Quelle und mit ungültigem Ablauf", () => {
      expect(normalizeTafelInfo({ sourceId: "b", title: "t" })).toBeNull();
      expect(normalizeTafelInfo({ id: "a", title: "t" })).toBeNull();
      expect(
        normalizeTafelInfo({ id: "a", sourceId: "", title: "t" }),
      ).toBeNull();
      expect(
        normalizeTafelInfo({
          id: "a",
          sourceId: "b",
          title: "t",
          expiresAt: "irgendwann",
        }),
      ).toBeNull();
      expect(normalizeTafelInfo("kaputt")).toBeNull();
    });
  });

  describe("Aktivität und Ablauf", () => {
    it("braucht einen nicht leeren Titel", () => {
      expect(isContributionActive(info(), NOW_MS)).toBe(true);
      expect(isContributionActive(info({ title: "   " }), NOW_MS)).toBe(false);
      expect(isContributionActive(info({ title: "" }), NOW_MS)).toBe(false);
    });

    it("blendet nach expiresAt aus und bleibt ohne expiresAt dauerhaft", () => {
      const future = new Date(NOW_MS + 60_000).toISOString();
      const past = new Date(NOW_MS - 1).toISOString();
      expect(isContributionActive(info({ expiresAt: future }), NOW_MS)).toBe(
        true,
      );
      expect(isContributionActive(info({ expiresAt: past }), NOW_MS)).toBe(
        false,
      );
      expect(
        isContributionActive(
          info({ expiresAt: new Date(NOW_MS).toISOString() }),
          NOW_MS,
        ),
      ).toBe(false);
      expect(isContributionActive(info({ expiresAt: "kaputt" }), NOW_MS)).toBe(
        false,
      );
      expect(isContributionActive(info(), NOW_MS + 10 * 86_400_000)).toBe(true);
    });

    it("hasTafelEntryData prüft Eintrag im Katalog gegen die Zeit", () => {
      const expiresAt = new Date(NOW_MS + 5_000).toISOString();
      const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
        now: NOW,
        contributions: [info({ expiresAt })],
      });
      const entry = catalog.m[0];
      expect(entry?.id).toBe("contrib:teststrom:lage");
      expect(entry && hasTafelEntryData(entry, NOW_MS)).toBe(true);
      expect(entry && hasTafelEntryData(entry, NOW_MS + 5_000)).toBe(false);
    });
  });

  describe("Rotation im Katalog", () => {
    it("legt aktive Info-Tafeln zu den festen Tafeln des passenden Formats", () => {
      const base = buildTafelnByFormat(EMPTY_TAFEL_DATA, { now: NOW });
      const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
        now: NOW,
        contributions: [
          info({ id: "a", format: "s" }),
          info({ id: "b", format: "l" }),
          info({ id: "c", format: "l", title: "" }),
        ],
      });
      expect(catalog.s.map((e) => e.id)).toEqual([
        "contrib:a",
        ...base.s.map((e) => e.id),
      ]);
      expect(catalog.l.map((e) => e.id)).toEqual([
        "contrib:b",
        ...base.l.map((e) => e.id),
      ]);
      expect(catalog.m.map((e) => e.id)).toEqual(base.m.map((e) => e.id));
    });

    it("lässt gekaufte Tafeln und Ranglisten vor Info-Tafeln und vor den festen", () => {
      const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
        now: NOW,
        contributions: [
          info({ id: "i" }),
          {
            kind: "ranking",
            id: "r",
            format: "m",
            kicker: "Münztafel",
            title: "Rangliste",
            rows: [{ rank: 1, name: "Tom", value: "9" }],
          },
          {
            kind: "custom",
            id: "c",
            format: "m",
            text: "Gekauft",
            buyerName: "Tom",
            design: { color: "orange", pattern: "solid", icon: "none" },
            expiresAt: new Date(NOW_MS + 60_000).toISOString(),
          },
        ],
      });
      expect(catalog.m.slice(0, 3).map((e) => e.id)).toEqual([
        "contrib:c",
        "contrib:r",
        "contrib:i",
      ]);
    });

    it("lässt abgelaufene Info-Tafeln aus und führt doppelte Ids nur einmal", () => {
      const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
        now: NOW,
        contributions: [
          info({ id: "alt", expiresAt: new Date(NOW_MS - 1).toISOString() }),
          info({ id: "neu" }),
          info({ id: "neu", title: "Doppelt" }),
        ],
      });
      const ids = catalog.m.map((e) => e.id);
      expect(ids).not.toContain("contrib:alt");
      expect(ids.filter((id) => id === "contrib:neu")).toHaveLength(1);
    });

    it("reicht Info-Tafeln ins Laufband (Wert, Titel, Text, Kicker)", () => {
      const catalog = buildTafelnByFormat(EMPTY_TAFEL_DATA, {
        now: NOW,
        contributions: [
          info({
            kicker: "Stromlage",
            value: "98 %",
            title: "Netz stabil",
            text: "Keine Auffälligkeiten",
            href: "/werke",
          }),
        ],
        availableRoutes: new Set(["/", "/werke"]),
      });
      const entry = catalog.m[0];
      expect(entry && toLaufbandItem(entry)).toMatchObject({
        tone: "alert",
        kicker: "Stromlage",
        text: "98 % · Netz stabil · Keine Auffälligkeiten",
        href: "/werke",
      });
      expect(buildLaufbandItems(catalog)[0]?.text).toContain("Netz stabil");
    });
  });

  describe("Darstellung", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      (
        globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
      ).IS_REACT_ACT_ENVIRONMENT = true;
      localStorage.clear();
      vi.setSystemTime(NOW);
    });

    afterEach(() => {
      vi.useRealTimers();
      document.body.innerHTML = "";
    });

    it("zeigt Format s als Laufschrift, m mit Wert und Foto, l mit Text", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const entries: ContributedTafel[] = [
        info({
          id: "s1",
          format: "s",
          tone: "warn",
          title: "Netz stabil",
          text: "Alles im grünen Bereich",
        }),
        info({
          id: "m1",
          format: "m",
          tone: "orange",
          kicker: "Abrissmeister",
          value: "42",
          title: "Tom",
          text: "Hat wieder alles abgerissen",
          avatar: "/team/tom.jpg",
          href: "/team",
        }),
        info({
          id: "l1",
          format: "l",
          tone: "blueprint",
          kicker: "Kapazität",
          value: "7",
          title: "Nummern frei",
          text: "Solange der Vorrat reicht",
        }),
      ];
      const root = renderWorld(container, {
        initialContributions: entries,
        availableRoutes: new Set(["/", "/team"]),
      });
      try {
        const sSlot = container.querySelector('[data-tafel-slot="left-s"]');
        const sCard = sSlot?.querySelector('[data-tafel-kind="info"]');
        expect(sCard?.getAttribute("data-tafel-format")).toBe("s");
        expect(sCard?.className).toContain("tafel--warn");
        expect(sCard?.className).toContain("tafel--info-s");
        const ticker = sCard?.querySelector(".tafel-info__ticker");
        expect(ticker?.textContent).toBe(
          "Netz stabil · Alles im grünen Bereich",
        );
        expect(ticker?.className).not.toContain("tafel-info__ticker--static");

        const mSlot = container.querySelector('[data-tafel-slot="left-m"]');
        const mCard = mSlot?.querySelector('[data-tafel-kind="info"]');
        expect(mCard?.tagName).toBe("A");
        expect(mCard?.className).toContain("tafel--orange");
        expect(mCard?.querySelector(".tafel__kicker")?.textContent).toBe(
          "Abrissmeister",
        );
        expect(mCard?.querySelector(".tafel-info__value--m")?.textContent).toBe(
          "42",
        );
        expect(mCard?.querySelector("img")?.getAttribute("src")).toBe(
          "/team/tom.jpg",
        );
        expect(mCard?.textContent).toContain("Hat wieder alles abgerissen");

        const lSlot = container.querySelector('[data-tafel-slot="left-l"]');
        const lCard = lSlot?.querySelector('[data-tafel-kind="info"]');
        expect(lCard?.className).toContain("tafel--blueprint");
        expect(lCard?.querySelector(".tafel-info__value--l")?.textContent).toBe(
          "7",
        );
        expect(lCard?.querySelector(".tafel-info__title--l")?.textContent).toBe(
          "Nummern frei",
        );
        expect(lCard?.querySelector("a, button")).toBeNull();
      } finally {
        act(() => root.unmount());
      }
    });

    it("rendert jeden Ton und kennt dabei weder Werbenamen noch Inline-Styles", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      for (const tone of tafelTones) {
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = renderWorld(container, {
          initialContributions: [
            info({ id: `ton-${tone}`, format: "m", tone, value: "1" }),
          ],
        });
        try {
          const card = container.querySelector(
            '[data-tafel-slot="left-m"] [data-tafel-kind="info"]',
          );
          expect(card, `Ton ${tone}`).not.toBeNull();
          expect(card?.className).toContain(`tafel--${tone}`);
          expect(card?.getAttribute("data-tafel-tone")).toBe(tone);
          expect(card?.outerHTML).not.toContain("style=");
          expect(card?.outerHTML.toLowerCase()).not.toMatch(
            /\b(ad|ads|advert|banner|werbung)\b/,
          );
        } finally {
          act(() => root.unmount());
        }
      }
    });

    it("zeigt die Laufschrift bei prefers-reduced-motion statisch und abgeschnitten", () => {
      mockMatchMedia({ wide: true, reducedMotion: true });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = renderWorld(container, {
        initialContributions: [
          info({
            format: "s",
            title: "Ein sehr langer Titel",
            text: "und noch mehr Text",
          }),
        ],
      });
      try {
        const ticker = container.querySelector(
          '[data-tafel-slot="left-s"] .tafel-info__ticker',
        );
        expect(ticker?.className).toContain("tafel-info__ticker--static");
        expect(ticker?.getAttribute("title")).toBe(
          "Ein sehr langer Titel · und noch mehr Text",
        );
      } finally {
        act(() => root.unmount());
      }
    });

    it("steckt Info-Tafeln auf passende Plätze und lässt gekaufte Tafeln den Vorrang", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const entries: ContributedTafel[] = [
        {
          kind: "custom",
          id: "kauf",
          format: "m",
          text: "Gekaufte Tafel",
          buyerName: "Tom",
          design: { color: "neon", pattern: "solid", icon: "none" },
          expiresAt: new Date(NOW_MS + 3_600_000).toISOString(),
        },
        info({ id: "i-m", format: "m", title: "Info mittel" }),
        info({ id: "i-s", format: "s", title: "Info klein" }),
      ];
      const root = renderWorld(container, { initialContributions: entries });
      try {
        expect(
          container.querySelector('[data-tafel-slot="left-m"]')?.textContent,
        ).toContain("Gekaufte Tafel");
        expect(
          container.querySelector('[data-tafel-slot="right-m"]')?.textContent,
        ).toContain("Info mittel");
        expect(
          container.querySelector('[data-tafel-slot="left-s"]')?.textContent,
        ).toContain("Info klein");
        expect(
          container.querySelector('[data-tafel-slot="left-l"]')?.textContent,
        ).not.toContain("Info");

        // Über viele Wechsel hinweg kommen gekaufte, Info- und feste Tafeln im Format m vor.
        const seen = new Set<string>();
        for (let i = 0; i < 24; i++) {
          act(() => {
            vi.advanceTimersByTime(12_000);
          });
          for (const key of ["left-m", "right-m"]) {
            const id = container
              .querySelector(`[data-tafel-slot="${key}"] [data-tafel-id]`)
              ?.getAttribute("data-tafel-id");
            if (id) seen.add(id);
          }
        }
        expect(seen.has("contrib:kauf")).toBe(true);
        expect(seen.has("contrib:i-m")).toBe(true);
        expect([...seen].some((id) => !id.startsWith("contrib:"))).toBe(true);
      } finally {
        act(() => root.unmount());
      }
    });

    it("lässt Info-Tafeln nach expiresAt verschwinden (Masten und Laufband)", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = renderWorld(container, {
        initialContributions: [
          info({
            format: "m",
            title: "Nur kurz da",
            expiresAt: new Date(NOW_MS + 60_000).toISOString(),
          }),
        ],
      });
      try {
        expect(container.textContent).toContain("Nur kurz da");
        act(() => {
          vi.advanceTimersByTime(61_000);
        });
        expect(container.textContent).not.toContain("Nur kurz da");
        expect(container.querySelector('[data-tafel-kind="info"]')).toBeNull();
      } finally {
        act(() => root.unmount());
      }
    });

    it("zeigt Info-Tafeln im Laufband und blendet sie dort nach Ablauf aus", () => {
      mockMatchMedia({ wide: false, reducedMotion: false });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = renderWorld(container, {
        initialContributions: [
          info({
            title: "Laufband-Meldung",
            expiresAt: new Date(NOW_MS + 60_000).toISOString(),
          }),
        ],
      });
      try {
        expect(
          container.querySelector(".tafel-laufband")?.textContent,
        ).toContain("Laufband-Meldung");
        act(() => {
          vi.advanceTimersByTime(61_000);
        });
        expect(
          container.querySelector(".tafel-laufband")?.textContent,
        ).not.toContain("Laufband-Meldung");
      } finally {
        act(() => root.unmount());
      }
    });

    it("nimmt eine Info-Tafel eines anderen Moduls über den Core-Slot an", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      const container = document.createElement("div");
      document.body.appendChild(container);
      const moduleEntries: ContributedTafel[] = [
        info({
          id: "teststrom:lage",
          format: "l",
          tone: "alert",
          kicker: "Stromlage",
          title: "Kraftwerk unterversorgt",
        }),
      ];
      const root = renderWorld(container, { moduleEntries });
      try {
        const card = container.querySelector(
          '[data-tafel-slot="left-l"] [data-tafel-kind="info"]',
        );
        expect(card?.textContent).toContain("Kraftwerk unterversorgt");
        expect(card?.getAttribute("data-tafel-source")).toBe("teststrom");
        expect(card?.className).toContain("tafel--alert");
      } finally {
        act(() => root.unmount());
      }
    });

    it("zeigt die Vorschau einer Info-Tafel in jedem Format", () => {
      mockMatchMedia({ wide: true, reducedMotion: false });
      const formats: TafelFormat[] = ["s", "m", "l"];
      for (const format of formats) {
        const container = document.createElement("div");
        document.body.appendChild(container);
        const root = createRoot(container);
        act(() => {
          root.render(
            <QueryClientProvider client={new QueryClient()}>
              <TafelSlotProvider>
                <TafelnProvider initialData={EMPTY_TAFEL_DATA}>
                  <TafelPreview
                    kind="info"
                    info={info({
                      format,
                      title: "Vorschau-Titel",
                      value: "5",
                    })}
                  />
                </TafelnProvider>
              </TafelSlotProvider>
            </QueryClientProvider>,
          );
        });
        try {
          const preview = container.querySelector("[data-tafel-preview]");
          expect(preview?.getAttribute("data-tafel-kind")).toBe("info");
          expect(preview?.textContent).toContain("Vorschau-Titel");
          expect(
            preview?.querySelector(`.tafel--info-${format}`),
          ).not.toBeNull();
        } finally {
          act(() => root.unmount());
        }
      }
    });
  });

  describe("Gestaltung (CSS)", () => {
    const css = readFileSync(
      resolve(import.meta.dirname, "tafeln.css"),
      "utf8",
    );
    const start = css.indexOf("Daten-Tafel „info“");
    const end = css.indexOf("Live-Vorschau im Gestaltungsdialog");
    const block = css.slice(start, end);

    it("nutzt für die Laufschrift nur transform und hat einen statischen Rückfall", () => {
      expect(start).toBeGreaterThan(-1);
      const keyframes = block.match(
        /@keyframes tafel-info-ticker\s*{[\s\S]*?\n}\n/,
      )?.[0];
      expect(keyframes).toContain("transform");
      expect(keyframes).not.toMatch(/\b(left|margin|width|top|height)\s*:/);
      const reduced = css.slice(
        css.indexOf("@media (prefers-reduced-motion: reduce)"),
      );
      expect(reduced).toMatch(
        /\.tafel-info__ticker-text\s*{[^}]*animation:\s*none/,
      );
      expect(reduced).toMatch(
        /\.tafel-info__ticker\s*{[^}]*text-overflow:\s*ellipsis/,
      );
    });

    it("kommt ohne feste Farbwerte und ohne werbetypische Namen aus", () => {
      expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(block).not.toMatch(/rgb\(|hsl\(/);
      expect(block.toLowerCase()).not.toMatch(/\b(ads?|advert|banner)\b/);
    });
  });

  describe("Modulgrenze", () => {
    const modulesDir = resolve(import.meta.dirname, "..");

    function sources(dir: string): string[] {
      const files: string[] = [];
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = resolve(dir, entry.name);
        if (entry.isDirectory()) {
          files.push(...sources(full));
        } else if (
          /\.(ts|tsx)$/.test(entry.name) &&
          !/\.test\./.test(entry.name)
        ) {
          files.push(full);
        }
      }
      return files;
    }

    const others = readdirSync(modulesDir, { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== "tafeln")
      .map((e) => e.name);

    it("tafeln importiert kein anderes Modul", () => {
      for (const file of sources(resolve(modulesDir, "tafeln"))) {
        const content = readFileSync(file, "utf8");
        for (const name of others) {
          expect(content, `${file} darf ${name} nicht importieren`).not.toMatch(
            new RegExp(`from\\s+["'][^"']*/${name}(?:/|["'])`),
          );
        }
      }
    });

    it("kein anderes Modul importiert aus tafeln", () => {
      for (const name of others) {
        for (const file of sources(resolve(modulesDir, name))) {
          expect(
            readFileSync(file, "utf8"),
            `${file} darf tafeln nicht importieren`,
          ).not.toMatch(/from\s+["'][^"']*\/tafeln(?:\/|["'])/);
        }
      }
    });
  });
});
