// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Boxes, Factory, Users } from "lucide-react";
import { act, type ComponentType, lazy } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WebModule } from "../modules";
import { sessionQueryKey } from "./auth/gate";
import { buildHubTiles, buildHubWidgets, Hub, pickHubHero } from "./hub";

const NOW = new Date(2026, 11, 10, 9, 30);

function Metric() {
  return <span>4 in Betrieb</span>;
}

function Widget() {
  return <p>Werkslage: alles ruhig.</p>;
}

function HeroA() {
  return <section data-testid="hero-a">Kopf A</section>;
}

function HeroB() {
  return <section data-testid="hero-b">Kopf B</section>;
}

function ThrowingHero(): never {
  throw new Error("Kopf kaputt");
}

function ThrowingWidget(): never {
  throw new Error("Widget kaputt");
}

function ThrowingMetric(): never {
  throw new Error("Kennzahl kaputt");
}

const flaky = { fail: true };

function Flaky() {
  if (flaky.fail) {
    throw new Error("noch nicht");
  }
  return <p>Wieder da.</p>;
}

function mod(
  id: string,
  title: string,
  extra: Partial<WebModule> = {},
): WebModule {
  return {
    id,
    title,
    icon: Boxes,
    routes: [{ path: `/${id}`, element: null }],
    nav: { label: title, order: 1 },
    ...extra,
  };
}

function createModules(): WebModule[] {
  return [
    mod("alpha", "Alpha", {
      icon: Factory,
      nav: { label: "Alpha", order: 2 },
      hub: {
        widget: Widget,
        widgetOrder: 20,
        tileMetric: Metric,
      },
    }),
    mod("beta", "Beta", {
      nav: { label: "Beta", order: 1 },
      hub: { widget: ThrowingWidget, widgetOrder: 10, widgetSize: "wide" },
    }),
    mod("gamma", "Gamma", {
      icon: Users,
      nav: { label: "Gamma", order: 3 },
      hub: { tileMetric: ThrowingMetric },
    }),
    // Ohne Navigationseintrag: keine Kachel.
    mod("stumm", "Stumm", { nav: undefined }),
  ];
}

describe("Hub-Metadaten der Module", () => {
  it("erzeugt je Modul mit Navigationseintrag eine Kachel in Navigationsreihenfolge", () => {
    const tiles = buildHubTiles(createModules());
    expect(tiles.map((tile) => [tile.title, tile.to])).toEqual([
      ["Beta", "/beta"],
      ["Alpha", "/alpha"],
      ["Gamma", "/gamma"],
    ]);
    expect(tiles.find((tile) => tile.moduleId === "alpha")?.metric).toBe(
      Metric,
    );
  });

  it("findet auch Module, die über Navigationsgruppen und Dropdowns eingehängt sind", () => {
    const tiles = buildHubTiles([
      mod("alpha", "Alpha", {
        nav: undefined,
        menuItems: [
          {
            label: "Alpha-System",
            order: 1,
            items: [
              { to: "/alpha", label: "Übersicht" },
              { to: "/alpha/liste", label: "Liste" },
            ],
          },
        ],
      }),
      mod("beta", "Beta", {
        nav: { label: "Beta", order: 2, group: "members" },
      }),
      mod("gamma", "Gamma", {
        nav: undefined,
        menuItems: [
          { to: "/gamma/b", label: "B", order: 4, group: "members" },
          { to: "/gamma/a", label: "A", order: 3, group: "members" },
        ],
      }),
    ]);
    expect(tiles.map((tile) => [tile.moduleId, tile.to])).toEqual([
      ["alpha", "/alpha"],
      ["beta", "/beta"],
      ["gamma", "/gamma/a"],
    ]);
  });

  it("erzeugt eine Kachel für Module ohne Navigationseintrag über hub.tile und sortiert sie ein", () => {
    const tiles = buildHubTiles([
      mod("alpha", "Alpha", { nav: { label: "Alpha", order: 1 } }),
      mod("beta", "Beta", { nav: { label: "Beta", order: 3 } }),
      mod("still", "Still", {
        nav: undefined,
        hub: { tile: { to: "/still", order: 2 }, tileMetric: Metric },
      }),
      mod("ende", "Ende", {
        nav: undefined,
        hub: { tile: { to: "/ende", order: 9 } },
      }),
      // Ohne hub.tile und ohne nav bleibt es ohne Kachel.
      mod("stumm", "Stumm", { nav: undefined }),
    ]);
    expect(tiles.map((tile) => [tile.moduleId, tile.to])).toEqual([
      ["alpha", "/alpha"],
      ["still", "/still"],
      ["beta", "/beta"],
      ["ende", "/ende"],
    ]);
    expect(tiles[1]?.metric).toBe(Metric);
  });

  it("lässt hub.tile bei Modulen mit Navigationseintrag unberücksichtigt", () => {
    const tiles = buildHubTiles([
      mod("alpha", "Alpha", {
        nav: { label: "Alpha", order: 1 },
        hub: { tile: { to: "/anders", order: 5 } },
      }),
    ]);
    expect(tiles.map((tile) => tile.to)).toEqual(["/alpha"]);
  });

  it("sortiert Widgets nach widgetOrder und merkt sich die Größe", () => {
    const widgets = buildHubWidgets(createModules());
    expect(widgets.map((w) => [w.moduleId, w.wide])).toEqual([
      ["beta", true],
      ["alpha", false],
    ]);
  });

  it("erkennt Widgets für die Seitenspalte", () => {
    const widgets = buildHubWidgets([
      mod("feed", "Feed", { hub: { widget: Widget, widgetSize: "side" } }),
      mod("alpha", "Alpha", { hub: { widget: Widget } }),
    ]);
    expect(widgets.map((w) => [w.moduleId, w.side, w.wide])).toEqual([
      ["feed", true, false],
      ["alpha", false, false],
    ]);
  });

  it("legt Kacheln und Widgets ohne Hub-Feld nicht an", () => {
    expect(buildHubWidgets([mod("a", "A")])).toEqual([]);
    expect(buildHubTiles([mod("a", "A")])).toHaveLength(1);
  });
});

describe("Hub", () => {
  let container: HTMLDivElement;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    container = document.createElement("div");
    document.body.appendChild(container);
  });

  afterEach(() => {
    errorSpy.mockRestore();
    document.body.innerHTML = "";
  });

  function render(modules: readonly WebModule[], at: Date = NOW, named = true) {
    const client = new QueryClient();
    if (named) {
      client.setQueryData(sessionQueryKey, {
        id: 1,
        slug: "tom",
        name: "Tom",
        photo: "/team/tom.jpg",
        isAdmin: false,
        pinMustChange: false,
      });
    }
    const root = createRoot(container);
    act(() => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={client}>
            <Hub modules={modules} now={at} />
          </QueryClientProvider>
        </MemoryRouter>,
      );
    });
    return root;
  }

  it("zeigt Begrüßung nach Tageszeit, Datumszeile und App-Kacheln mit Links, ohne Mainframe-Zeile", () => {
    render(createModules());

    // NOW ist 09:30 Uhr: Morgen.
    expect(container.querySelector("h1")?.textContent).toBe(
      "Guten Morgen, Tom",
    );
    const time = container.querySelector("time");
    expect(time?.getAttribute("datetime")).toBe("2026-12-10");
    expect(time?.parentElement?.textContent).toBe(
      "Lagebericht vom 10. Dezember 2026",
    );
    expect(time?.parentElement?.className).toContain("text-accent");
    expect(container.textContent).not.toContain(
      "INTERGALAKTISCHE BAUSTANDARD ORGANISATION",
    );
    expect(container.querySelector('[data-slot="mainframe-line"]')).toBeNull();

    const tiles = Array.from(
      container.querySelectorAll<HTMLAnchorElement>("a[data-hub-tile]"),
    );
    expect(tiles.map((tile) => tile.getAttribute("href"))).toEqual([
      "/beta",
      "/alpha",
      "/gamma",
    ]);
    expect(tiles[1]?.textContent).toContain("Alpha");
    // Zwei Spalten auf dem Handy.
    expect(tiles[0]?.parentElement?.className).toContain("grid-cols-2");
  });

  it("grüßt nach Tageszeit und lässt ohne Profilnamen den Namen weg", () => {
    render(createModules(), new Date(2026, 11, 10, 14, 0));
    expect(container.querySelector("h1")?.textContent).toBe("Guten Tag, Tom");
    document.body.innerHTML = "";
    container = document.createElement("div");
    document.body.appendChild(container);
    render(createModules(), new Date(2026, 11, 10, 20, 0), false);
    expect(container.querySelector("h1")?.textContent).toBe("Guten Abend");
  });

  it("stellt Seitenspalten-Widgets neben die Apps und lässt das Raster darunter", () => {
    render([
      mod("alpha", "Alpha", { hub: { widget: Widget, widgetOrder: 20 } }),
      mod("feed", "Feed", {
        nav: undefined,
        hub: {
          widget: () => <p>Funk</p>,
          widgetSize: "side",
          tile: { to: "/feed", order: 5 },
        },
      }),
    ]);
    const side = container.querySelector("[data-hub-side]");
    expect(side?.querySelector('[data-hub-widget="feed"]')).not.toBeNull();
    expect(side?.querySelector('[data-hub-widget="alpha"]')).toBeNull();
    const apps = container.querySelector("section[data-hub-tiles]");
    expect(apps?.parentElement).toBe(side?.parentElement);
    expect(apps?.parentElement?.className).toContain("lg:grid-cols-");
    // Das Raster „Meldungen der Apps“ enthält nur das normale Widget.
    const grid = container.querySelector("#hub-widgets")?.parentElement;
    expect(grid?.querySelector('[data-hub-widget="alpha"]')).not.toBeNull();
    expect(grid?.querySelector('[data-hub-widget="feed"]')).toBeNull();
  });

  it("zeigt die angemeldete Kennzahl in der Kachel und das Widget im Raster", () => {
    render(createModules());

    const alphaTile = container.querySelector('a[data-hub-tile="alpha"]');
    expect(alphaTile?.textContent).toContain("4 in Betrieb");
    expect(container.textContent).toContain("Werkslage: alles ruhig.");
    expect(container.textContent).toContain("Meldungen der Apps");
  });

  it("isoliert ein werfendes Widget: Fehlermeldung, Rest des Hubs bleibt", () => {
    render(createModules());

    const broken = container.querySelector('[data-hub-widget="beta"]');
    expect(broken?.getAttribute("class")).toContain("md:col-span-2");
    expect(broken?.querySelector('[role="alert"]')?.textContent).toContain(
      "Widget nicht verfügbar",
    );
    expect(broken?.textContent).toContain("„Beta“");
    expect(broken?.textContent).not.toContain("Widget kaputt");

    expect(container.querySelector("h1")).not.toBeNull();
    expect(container.querySelectorAll("a[data-hub-tile]")).toHaveLength(3);
    expect(
      container.querySelector('[data-hub-widget="alpha"]')?.textContent,
    ).toContain("Werkslage: alles ruhig.");
    expect(errorSpy).toHaveBeenCalled();
  });

  it("zeigt bei einer werfenden Kennzahl nur dort einen Hinweis; die Kachel bleibt ein Link", () => {
    render(createModules());

    const tile = container.querySelector('a[data-hub-tile="gamma"]');
    expect(tile?.getAttribute("href")).toBe("/gamma");
    expect(tile?.textContent).toContain("Kennzahl nicht verfügbar");
  });

  it("rendert genau einen Hero ganz oben, über der Begrüßung", () => {
    const modules = [
      mod("alpha", "Alpha", { hub: { hero: HeroA } }),
      mod("beta", "Beta", { hub: { hero: HeroB } }),
    ];
    expect(pickHubHero(modules)).toBe(HeroA);
    expect(pickHubHero([mod("x", "X")])).toBeUndefined();
    render(modules);

    expect(container.querySelectorAll('[data-testid^="hero-"]')).toHaveLength(
      1,
    );
    const hero = container.querySelector('[data-testid="hero-a"]');
    const h1 = container.querySelector("h1");
    expect(hero).not.toBeNull();
    expect(h1).not.toBeNull();
    expect(
      (hero as Element).compareDocumentPosition(h1 as Node) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("zeigt ohne Hero keinen Kopf und lässt den Hub bei werfendem Hero stehen", () => {
    render([mod("alpha", "Alpha")]);
    expect(container.querySelector("[data-testid^='hero-']")).toBeNull();
    expect(container.querySelector("h1")).not.toBeNull();
    document.body.innerHTML = "";
    container = document.createElement("div");
    document.body.appendChild(container);
    render([mod("alpha", "Alpha", { hub: { hero: ThrowingHero } })]);
    expect(container.querySelector("h1")).not.toBeNull();
    expect(container.querySelectorAll("a[data-hub-tile]")).toHaveLength(1);
  });

  it("versucht ein Widget nach „Widget neu laden“ erneut", () => {
    flaky.fail = true;
    render([mod("flaky", "Flaky", { hub: { widget: Flaky } })]);

    const retry = Array.from(container.querySelectorAll("button")).find(
      (button) => button.textContent === "Widget neu laden",
    );
    expect(retry).toBeDefined();
    flaky.fail = false;
    act(() => {
      retry?.click();
    });
    expect(container.textContent).toContain("Wieder da.");
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it("zeigt je Widget einen Ladezustand, bis es bereit ist", async () => {
    let resolve: (value: { default: ComponentType }) => void = () => {};
    const Lazy = lazy(
      () =>
        new Promise<{ default: ComponentType }>((res) => {
          resolve = res;
        }),
    );
    render([
      mod("langsam", "Langsam", { hub: { widget: Lazy } }),
      mod("schnell", "Schnell", { hub: { widget: Widget } }),
    ]);

    expect(container.textContent).toContain("Langsam wird geladen …");
    expect(container.textContent).toContain("Werkslage: alles ruhig.");

    await act(async () => {
      resolve({ default: () => <p>Langsam fertig.</p> });
    });
    expect(container.textContent).toContain("Langsam fertig.");
    expect(container.textContent).not.toContain("Langsam wird geladen");
  });

  it("rendert keinen Widget-Bereich, wenn kein Modul ein Widget anmeldet", () => {
    render([mod("alpha", "Alpha")]);

    expect(container.textContent).not.toContain("Meldungen der Apps");
    expect(container.querySelectorAll("a[data-hub-tile]")).toHaveLength(1);
  });

  it("richtet Kacheln nach der Breite des Kachelbereichs aus, nicht nach dem Fenster", () => {
    render(createModules());

    const area = container.querySelector("[data-hub-tiles]");
    expect(area?.className).toContain("@container");
    const grid = container.querySelector("a[data-hub-tile]")?.parentElement;
    expect(grid?.className).toContain("grid-cols-2");
    expect(grid?.className).toContain("@[36.5rem]:grid-cols-3");
    expect(grid?.className).toContain("@[49rem]:grid-cols-4");
    expect(grid?.className).not.toMatch(/(^|\s)(sm|md|lg|xl):grid-cols/);
  });

  it("gibt jeder Kachel dieselbe Struktur, auch ohne Kennzahl, und bricht Titel nicht im Wort", () => {
    render(createModules());

    const withMetric = container.querySelector('a[data-hub-tile="alpha"]');
    const withoutMetric = container.querySelector('a[data-hub-tile="beta"]');
    const shape = (tile: Element | null) =>
      tile
        ?.querySelector("span")
        ?.children[0]?.hasAttribute("data-hub-tile-icon")
        ? Array.from(tile.querySelectorAll("span[class], div")).map(
            (node) => node.tagName + node.className,
          )
        : null;
    // Gleiche Knoten und Klassen: Symbol, Titel und Kennzahl-Platz sind immer da.
    expect(shape(withoutMetric)).toEqual(shape(withMetric));
    for (const tile of [withMetric, withoutMetric]) {
      const title = tile?.querySelector("div[class*='font-wide']");
      expect(title?.className).toContain("whitespace-nowrap");
      expect(title?.className).not.toContain("wrap-anywhere");
    }
    // Reihenfolge: Symbol, dann Titel, dann Kennzahl.
    const parts = Array.from(
      withMetric?.querySelectorAll("[data-hub-tile-icon], div") ?? [],
    ).map((node) => node.textContent);
    expect(parts[0]).toBe("");
    expect(parts[1]).toBe("Alpha");
    expect(parts[2]).toBe("4 in Betrieb");
    expect(withoutMetric?.textContent).toBe("Beta");
  });

  it("schneidet eine zu lange Kennzahl einzeilig ab und legt den vollen Text in title", () => {
    render(createModules());

    const line = container.querySelector(
      'a[data-hub-tile="alpha"] span.truncate',
    );
    expect(line?.getAttribute("title")).toBe("4 in Betrieb");
    expect(
      container
        .querySelector('a[data-hub-tile="beta"] span.truncate')
        ?.hasAttribute("title"),
    ).toBe(false);
  });

  describe("Anlege-Zeile", () => {
    const createModulesWithEntries = () => [
      mod("alpha", "Alpha", {
        nav: { label: "Alpha", order: 1 },
        create: [
          { label: "Neuer Plan", to: "/alpha/neu", order: 20 },
          { label: "Neue Norm", to: "/alpha/norm", order: 10 },
        ],
      }),
      mod("beta", "Beta", {
        nav: { label: "Beta", order: 2 },
        create: [{ label: "Neues Werk", to: "/beta/neu", order: 15 }],
      }),
    ];

    it("zeigt unter „Neu anlegen“ je Menüeintrag einen echten Link mit „+“, in Menü-Reihenfolge", () => {
      render(createModulesWithEntries());

      const row = container.querySelector("[data-hub-create]");
      expect(row?.querySelector("h2")?.textContent).toBe("Neu anlegen");
      const links = Array.from(
        row?.querySelectorAll<HTMLAnchorElement>("a") ?? [],
      );
      expect(links.map((link) => link.textContent)).toEqual([
        "+ Neue Norm",
        "+ Neues Werk",
        "+ Neuer Plan",
      ]);
      expect(links.map((link) => link.getAttribute("href"))).toEqual([
        "/alpha/norm",
        "/beta/neu",
        "/alpha/neu",
      ]);
      expect(links[0]?.className).toContain("h-11");
    });

    it("liegt im selben Raster wie die Kacheln, direkt davor", () => {
      render(createModulesWithEntries());

      const area = container.querySelector("[data-hub-tiles]");
      const grids = Array.from(
        area?.querySelectorAll("[class*='grid-cols-2']") ?? [],
      );
      expect(grids).toHaveLength(2);
      expect(grids[0]?.className).toBe(grids[1]?.className);
      expect(grids[0]?.compareDocumentPosition(grids[1])).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it("entfällt samt Überschrift, wenn kein Modul Einträge meldet", () => {
      render(createModules());

      expect(container.querySelector("[data-hub-create]")).toBeNull();
      expect(container.textContent).not.toContain("Neu anlegen");
    });
  });
});
