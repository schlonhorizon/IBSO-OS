// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defaultTafelDesign, type SessionProfile } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { sessionQueryKey } from "../../core/auth/gate";
import { ProfileTabsProvider, useProfileTabs } from "../../core/profile-tabs";
import { ToastProvider } from "../../ui";
import { CoinAccount } from "./account";
import { type Account, type Board, coinKeys, type ShopData } from "./api";
import { BalanceControl, dutyElapsed } from "./balance-control";
import { BoardPage } from "./board";
import { CoinFeedAction } from "./feed-action";
import { buildPersonalizedSvg, escapeSvgText } from "./graphics";
import { PrintDocumentPage } from "./print";
import { applyCosmeticsToDom, CoinsProvider } from "./runtime";
import { assetUrl, ShopPage } from "./shop";
import { TafelEditorDialog } from "./tafel-editor";

const SAMPLE_SESSION: SessionProfile = {
  id: 1,
  slug: "tom",
  name: "Tom",
  photo: "/team/tom.jpg",
  isAdmin: true,
  pinMustChange: false,
};

const SAMPLE_ACCOUNT: Account = {
  id: 1,
  slug: "tom",
  name: "Tom",
  duty: { session: 0, today: 0, total: 0 },
  balance: 140,
  earned: 260,
  title: "Mittelstand nach Merz'scher Definition",
  frame: "gold",
  nameColor: "orange",
  nameStyle: null,
  loginEffectEnabled: true,
  statement: [
    {
      id: 2,
      amount: -75,
      kind: "purchase",
      memo: "Mitarbeiter des Monats",
      createdAt: "2026-12-07T14:00:00.000Z",
    },
    {
      id: 1,
      amount: 30,
      kind: "norm",
      memo: "Norm angelegt · IBSO 1101",
      createdAt: "2026-12-07T12:00:00.000Z",
    },
  ],
  inventory: [
    {
      id: 10,
      active: true,
      text: null,
      personalization: null,
      expiresAt: null,
      usedAt: null,
      loginEffectMode: null,
      purchasedAt: "2026-12-07T13:00:00.000Z",
      item: {
        id: "gold",
        name: "Goldrahmen",
        description: "Für Personalakten mit besonderer Strahlkraft.",
        price: 45,
        kind: "frame",
        value: "gold",
        personal: null,
      },
    },
    {
      id: 11,
      active: false,
      text: null,
      personalization: null,
      expiresAt: null,
      usedAt: null,
      loginEffectMode: null,
      purchasedAt: "2026-12-07T14:00:00.000Z",
      item: {
        id: "employee",
        name: "Mitarbeiter des Monats",
        description: "Persönliches Zertifikat.",
        price: 75,
        kind: "print",
        value: "employee",
        personal: [
          {
            key: "award",
            label: "Auszeichnung",
            type: "text",
            defaultValue:
              "Amtliche Auszeichnung der Intergalaktischen Münzstelle",
            maxLength: 80,
          },
        ],
      },
    },
    {
      id: 12,
      active: false,
      text: null,
      personalization: null,
      expiresAt: null,
      usedAt: null,
      loginEffectMode: null,
      purchasedAt: "2026-12-07T14:05:00.000Z",
      item: {
        id: "sick-note",
        name: "Krankmeldung",
        description: "Vordruck.",
        price: 10,
        kind: "print",
        value: "sick-note",
        personal: [
          {
            key: "reason",
            label: "Begründung",
            type: "text",
            defaultValue: "Bin 24/7 am Kotzen.",
            maxLength: 80,
          },
        ],
      },
    },
    {
      id: 13,
      active: false,
      text: null,
      personalization: null,
      expiresAt: null,
      usedAt: null,
      loginEffectMode: null,
      purchasedAt: "2026-12-07T14:10:00.000Z",
      item: {
        id: "parking-permit",
        name: "Mainframe-Parkausweis",
        description: "Parkausweis.",
        price: 18,
        kind: "print",
        value: "parking-permit",
        personal: [
          {
            key: "vehicle",
            label: "Fahrzeug",
            type: "text",
            defaultValue: "Werks-LKW · Schlepper · Explorermobil",
            maxLength: 80,
          },
        ],
      },
    },
  ],
  isOwn: true,
  canAdjust: true,
};

const SAMPLE_SHOP: ShopData = {
  balance: 140,
  buyer: {
    name: "Tom",
    title: "Mittelstand nach Merz'scher Definition",
  },
  items: [
    {
      id: "bronze",
      name: "Bronzerahmen",
      description: "Erste Ausführung.",
      price: 12,
      kind: "frame",
      value: "bronze",
      personal: null,
      owned: false,
      ownsPermanentEffect: false,
      ownedEntryId: null,
      ownedText: null,
      ownedExpiresAt: null,
      ownedPersonalization: null,
    },
    {
      id: "inspection",
      name: "Prüfplakette IBSO 1101",
      description: "Offizielle Sticker-Grafik als PNG.",
      price: 8,
      kind: "download",
      value: "pruefplakette.png",
      personal: null,
      owned: true,
      ownsPermanentEffect: false,
      ownedEntryId: 9,
      ownedText: null,
      ownedExpiresAt: null,
      ownedPersonalization: null,
    },
    {
      id: "spotlight",
      name: "Eigene Tafel (Format M)",
      description: "Dein Text auf einer IBSO-Tafel für 24 Stunden.",
      price: 100,
      kind: "spotlight",
      value: "m",
      personal: null,
      owned: false,
      ownsPermanentEffect: false,
      ownedEntryId: null,
      ownedText: null,
      ownedExpiresAt: null,
      ownedPersonalization: null,
    },
  ],
};

const SAMPLE_BOARD: Board = {
  ranking: [
    {
      slug: "tom",
      name: "Tom",
      photo: "/team/tom.jpg",
      balance: 140,
      earned: 260,
      title: "Mittelstand nach Merz'scher Definition",
    },
    {
      slug: "grill",
      name: "Grill",
      photo: "/team/grill.jpg",
      balance: 50,
      earned: 30,
      title: "Geringverdiener",
    },
  ],
  spotlights: [
    {
      id: 7,
      name: "Tom",
      slug: "tom",
      text: "Norm 1101 gilt ab sofort im gesamten Sektor!",
      expiresAt: "2026-12-08T12:00:00.000Z",
      format: "m",
      design: defaultTafelDesign,
    },
  ],
  cosmetics: [
    { slug: "tom", kind: "frame", value: "gold" },
    { slug: "tom", kind: "name-color", value: "orange" },
  ],
};

function makeClient() {
  const client = new QueryClient();
  client.setQueryData(sessionQueryKey, SAMPLE_SESSION);
  client.setQueryData(coinKeys.account("tom"), SAMPLE_ACCOUNT);
  client.setQueryData(coinKeys.shop, SAMPLE_SHOP);
  client.setQueryData(coinKeys.board, SAMPLE_BOARD);
  client.setQueryData(["coins", "norm-count", 1], 7);
  return client;
}

describe("Web-Modul Coins & Shop", () => {
  it("liefert sichere Grafik-URLs und hat alle 5 IBSO-Shop-Grafiken im public-Ordner", () => {
    const publicDir = resolve(import.meta.dirname, "../../../public");
    for (const file of [
      "pruefplakette.png",
      "diensttasse.jpg",
      "dienstshirt.jpg",
      "blaupause-handy.png",
      "fachwerk-desktop.png",
    ]) {
      expect(assetUrl(file)).toBe(`/shop-grafiken/${file}`);
      expect(existsSync(resolve(publicDir, "shop-grafiken", file))).toBe(true);
    }
    expect(assetUrl("../secret.png")).toBeNull();
    expect(assetUrl("script.svg")).toBeNull();
    expect(assetUrl(null)).toBeNull();
  });

  it("rendert den IBSO-Shop mit Guthaben, Vorschauen, Kategorien und Kaufstatus", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/shop"]}>
        <QueryClientProvider client={makeClient()}>
          <ToastProvider>
            <ShopPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("IBSO-Shop");
    expect(html).toContain("Guthaben · 140 Coins");
    expect(html).toContain("Bronzerahmen");
    expect(html).toContain("Prüfplakette IBSO 1101");
    expect(html).toContain("/shop-grafiken/pruefplakette.png");
    expect(html).toContain("Im Inventar");
    expect(html).toContain("Text für die Tafel");
  });

  it("rendert Münzkonto, Titel, Kontoauszug, Inventar und Admin-Buchung auf dem Profil", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/tom"]}>
        <QueryClientProvider client={makeClient()}>
          <ToastProvider>
            <CoinAccount slug="tom" />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Münzkonto");
    expect(html).toContain("Mittelstand nach Merz&#x27;scher Definition");
    expect(html).toContain(
      "Nächste Stufe: Kann sich eine RTX 5090 leisten ab 600 Coins",
    );
    expect(html).toContain("140 Coins");
    expect(html).toContain("260 Coins");
    expect(html).toContain("Norm angelegt · IBSO 1101");
    expect(html).toContain("Goldrahmen");
    expect(html).toContain("Angelegt");
    expect(html).toContain("Korrektur buchen");
    expect(html).toContain("Login-Effekt beim Anmelden zeigen");
  });

  it("rendert die Rangliste als Daten-Tafel mit aktiven 24-h-Tafeln", () => {
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/muenztafel"]}>
        <QueryClientProvider client={makeClient()}>
          <BoardPage />
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Münztafel");
    expect(html).toContain("Live-Daten-Tafel");
    expect(html).toContain("Tom");
    expect(html).toContain("Grill");
    expect(html).toContain("Norm 1101 gilt ab sofort im gesamten Sektor!");
  });

  it("zeigt auf der höchsten Wohlstandsstufe den Abschluss-Hinweis im Profil", () => {
    const client = makeClient();
    client.setQueryData(coinKeys.account("tom"), {
      ...SAMPLE_ACCOUNT,
      earned: 1500,
      title: "Bill-Gates-Level",
    });

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/tom"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <CoinAccount slug="tom" />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );

    expect(html).toContain("Bill-Gates-Level");
    expect(html).toContain("Höchste Wohlstandsstufe erreicht.");
  });

  it("rendert alle Druckvorlagen mit Profildaten und sperrt nicht gekaufte Vorlagen", () => {
    const renderPrint = (itemId: string) =>
      renderToStaticMarkup(
        <MemoryRouter initialEntries={[`/shop/druck/${itemId}`]}>
          <QueryClientProvider client={makeClient()}>
            <Routes>
              <Route
                path="/shop/druck/:itemId"
                element={<PrintDocumentPage />}
              />
            </Routes>
          </QueryClientProvider>
        </MemoryRouter>,
      );

    const employeeHtml = renderPrint("employee");
    expect(employeeHtml).toContain("Mitarbeiter des Monats");
    expect(employeeHtml).toContain("Tom");
    expect(employeeHtml).toContain(
      "Mittelstand nach Merz&#x27;scher Definition",
    );
    expect(employeeHtml).toContain(">7<");
    expect(employeeHtml).toContain("Dokument drucken");

    const sickHtml = renderPrint("sick-note");
    expect(sickHtml).toContain("Krankmeldung");
    expect(sickHtml).toContain("Bin 24/7 am Kotzen.");
    expect(sickHtml).not.toContain("Rudolf");

    const parkingHtml = renderPrint("parking-permit");
    expect(parkingHtml).toContain("Mainframe-Parkausweis");

    const lockedHtml = renderPrint("unbekannt");
    expect(lockedHtml).toContain("Druckvorlage nicht freigeschaltet");
  });

  it("wendet Rahmen und Namensfarben per data-Attribut auf Profil und Feed an", () => {
    const main = document.createElement("main");
    main.innerHTML = `
      <section aria-label="Akte von Tom">
        <div><div><img src="/team/tom.jpg" alt="Tom" /></div></div>
        <h1>Tom</h1>
      </section>
      <article>
        <a href="/profil/tom">
          <span data-slot="avatar"><img src="/team/tom.jpg" alt="Tom" /></span>
          <span class="wrap-anywhere">Tom</span>
        </a>
      </article>
    `;

    applyCosmeticsToDom(main, SAMPLE_BOARD.cosmetics, "/profil/tom");

    expect(main.querySelector("h1")?.getAttribute("data-coin-name-color")).toBe(
      "orange",
    );
    expect(
      main
        .querySelector("section img")
        ?.parentElement?.getAttribute("data-coin-frame"),
    ).toBe("gold");
    expect(
      main
        .querySelector('[data-slot="avatar"]')
        ?.getAttribute("data-coin-frame"),
    ).toBe("gold");
    expect(
      main
        .querySelector("article span.wrap-anywhere")
        ?.getAttribute("data-coin-name-color"),
    ).toBe("orange");

    // Ablegen entfernt die Attribute sauber
    applyCosmeticsToDom(main, [], "/profil/tom");
    expect(main.querySelector("h1")?.hasAttribute("data-coin-name-color")).toBe(
      false,
    );
    expect(
      main
        .querySelector('[data-slot="avatar"]')
        ?.hasAttribute("data-coin-frame"),
    ).toBe(false);
  });

  it("wendet Namensstil auf Profil und Feed an und gibt ihm Vorrang vor Namensfarbe", () => {
    const main = document.createElement("main");
    main.innerHTML = `
      <section aria-label="Akte von Tom">
        <div><div><img src="/team/tom.jpg" alt="Tom" /></div></div>
        <h1>Tom</h1>
      </section>
      <article>
        <a href="/profil/tom">
          <span data-slot="avatar"><img src="/team/tom.jpg" alt="Tom" /></span>
          <span class="wrap-anywhere">Tom</span>
        </a>
      </article>
    `;

    // Sowohl Namensfarbe als auch Namensstil aktiv -> Namensstil gewinnt
    applyCosmeticsToDom(
      main,
      [
        { slug: "tom", kind: "name-color", value: "orange" },
        { slug: "tom", kind: "name-style", value: "neon" },
      ],
      "/profil/tom",
    );

    expect(main.querySelector("h1")?.getAttribute("data-coin-name-style")).toBe(
      "neon",
    );
    expect(main.querySelector("h1")?.hasAttribute("data-coin-name-color")).toBe(
      false,
    );
    expect(
      main
        .querySelector("article span.wrap-anywhere")
        ?.getAttribute("data-coin-name-style"),
    ).toBe("neon");
    expect(
      main
        .querySelector("article span.wrap-anywhere")
        ?.hasAttribute("data-coin-name-color"),
    ).toBe(false);

    // Wird der Stil abgelegt, greift wieder die aktive Namensfarbe
    applyCosmeticsToDom(
      main,
      [{ slug: "tom", kind: "name-color", value: "orange" }],
      "/profil/tom",
    );
    expect(main.querySelector("h1")?.hasAttribute("data-coin-name-style")).toBe(
      false,
    );
    expect(main.querySelector("h1")?.getAttribute("data-coin-name-color")).toBe(
      "orange",
    );
  });

  it("definiert alle fünf Namensstile inklusive prefers-reduced-motion in coins.css", () => {
    const css = readFileSync(resolve(__dirname, "coins.css"), "utf8");
    for (const style of ["marquee", "neon", "gold", "festive", "glitch"]) {
      expect(css).toContain(`[data-coin-name-style="${style}"]`);
    }
    expect(css).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*\[data-coin-name-style\][\s\S]*animation:\s*none/,
    );
  });

  it("hält beim Neon-Flackern mindestens 4.5:1 Kontrast im hellen Theme", () => {
    const css = readFileSync(resolve(__dirname, "coins.css"), "utf8");
    const keyframes =
      css.match(
        /@keyframes\s+coin-name-neon\s*\{((?:[^{}]*\{[^{}]*\})+)\s*\}/,
      )?.[1] ?? "";
    const opacities = Array.from(
      keyframes.matchAll(/\bopacity:\s*([^;}]+)/g),
      ([, value]) => Number(value),
    );

    // tokens.css (light): --accent-text #a84300, --surface-2 #e2e1db.
    // Blend each sRGB channel as opacity * text + (1 - opacity) * background.
    // Linearize the blended channels, then compute Y = 0.2126 R + 0.7152 G + 0.0722 B.
    // Solving (Y_background + 0.05) / (Y_blended + 0.05) = 4.5 gives opacity ≈ 0.9821.
    expect(opacities.length).toBeGreaterThan(0);
    expect(Math.min(...opacities)).toBeGreaterThanOrEqual(0.9821);
  });

  it("erzeugt alle 5 SVG-Grafikvorlagen mit Namen, Wohlstandsstufe und sauberer XML-Maskierung", () => {
    expect(escapeSvgText(`<script>"A&B"</script>'x'\n`)).toBe(
      "&lt;script&gt;&quot;A&amp;B&quot;&lt;/script&gt;&#39;x&#39; ",
    );

    for (const template of [
      "inspection",
      "mug",
      "shirt",
      "mobile",
      "desktop",
    ] as const) {
      const personalized = buildPersonalizedSvg({
        template,
        buyerName: `Tom <"Chef"> & Co`,
        buyerTitle: "Mittelstand nach Merz'scher Definition",
        personalization: { includeName: true, includeTitle: true },
      });
      expect(personalized).toContain("TOM &lt;&quot;CHEF&quot;&gt; &amp; CO");
      expect(personalized).toContain(
        "MITTELSTAND NACH MERZ&#39;SCHER DEFINITION",
      );
      expect(personalized).not.toContain("<script");
      expect(personalized).not.toContain(`<"Chef">`);

      const neutral = buildPersonalizedSvg({
        template,
        buyerName: "Tom",
        buyerTitle: "Mittelstand nach Merz'scher Definition",
        personalization: { includeName: false, includeTitle: false },
      });
      expect(neutral).not.toContain(">TOM<");
      expect(neutral).not.toContain(
        "MITTELSTAND NACH MERZ&#39;SCHER DEFINITION",
      );
    }
  });

  it("zeigt persönliche Vorschau, Felder und gespeicherte Texte in Shop, Druckseite und Inventar", () => {
    const customShop: ShopData = {
      balance: 140,
      buyer: { name: "Tom", title: "Mittelstand nach Merz'scher Definition" },
      items: [
        {
          id: "mug",
          name: "IBSO-Diensttasse",
          description: "Persönliche Tassen-Grafik als PNG.",
          price: 20,
          kind: "download",
          value: "diensttasse.jpg",
          personal: [
            {
              key: "includeName",
              label: "Meinen Namen aufdrucken",
              type: "boolean",
              defaultValue: true,
            },
            {
              key: "includeTitle",
              label: "Aktuelle Wohlstandsstufe aufdrucken",
              type: "boolean",
              defaultValue: true,
            },
          ],
          owned: false,
          ownsPermanentEffect: false,
          ownedEntryId: null,
          ownedText: null,
          ownedExpiresAt: null,
          ownedPersonalization: null,
        },
        {
          id: "sick-note",
          name: "Krankmeldung",
          description: "Vordruck.",
          price: 10,
          kind: "print",
          value: "sick-note",
          personal: [
            {
              key: "reason",
              label: "Begründung",
              type: "text",
              defaultValue: "Bin 24/7 am Kotzen.",
              maxLength: 80,
            },
          ],
          owned: false,
          ownsPermanentEffect: false,
          ownedEntryId: null,
          ownedText: null,
          ownedExpiresAt: null,
          ownedPersonalization: null,
        },
      ],
    };

    const customAccount: Account = {
      ...SAMPLE_ACCOUNT,
      inventory: [
        {
          id: 20,
          active: false,
          text: null,
          personalization: { includeName: true, includeTitle: true },
          expiresAt: null,
          usedAt: null,
          loginEffectMode: null,
          purchasedAt: "2026-12-08T01:00:00.000Z",
          item: customShop.items[0] as Account["inventory"][number]["item"],
        },
        {
          id: 21,
          active: false,
          text: null,
          personalization: {
            reason: `<script>alert("x")</script> & Schneesturm`,
          },
          expiresAt: null,
          usedAt: null,
          loginEffectMode: null,
          purchasedAt: "2026-12-08T01:01:00.000Z",
          item: customShop.items[1] as Account["inventory"][number]["item"],
        },
        {
          id: 22,
          active: false,
          text: null,
          personalization: { vehicle: "Cyber-Wagen 3000" },
          expiresAt: null,
          usedAt: null,
          loginEffectMode: null,
          purchasedAt: "2026-12-08T01:02:00.000Z",
          item: SAMPLE_ACCOUNT.inventory[3]
            ?.item as Account["inventory"][number]["item"],
        },
        {
          id: 23,
          active: false,
          text: null,
          personalization: { award: "Meister der Förderband-Symmetrie" },
          expiresAt: null,
          usedAt: null,
          loginEffectMode: null,
          purchasedAt: "2026-12-08T01:03:00.000Z",
          item: SAMPLE_ACCOUNT.inventory[1]
            ?.item as Account["inventory"][number]["item"],
        },
      ],
    };

    const client = makeClient();
    client.setQueryData(coinKeys.shop, customShop);
    client.setQueryData(coinKeys.account("tom"), customAccount);

    const shopHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/shop"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <ShopPage />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(shopHtml).toContain("Persönlich");
    expect(shopHtml).toContain("TOM");
    expect(shopHtml).toContain("MITTELSTAND NACH MERZ&#x27;SCHER DEFINITION");
    expect(shopHtml).toContain("Meinen Namen aufdrucken");
    expect(shopHtml).toContain("Begründung");
    expect(shopHtml).toContain("Vorschau vergrößern");

    const accountHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/profil/tom"]}>
        <QueryClientProvider client={client}>
          <ToastProvider>
            <CoinAccount slug="tom" />
          </ToastProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
    expect(accountHtml).toContain("Als PNG herunterladen");
    expect(accountHtml).toContain("Cyber-Wagen 3000");

    const renderPrint = (itemId: string) =>
      renderToStaticMarkup(
        <MemoryRouter initialEntries={[`/shop/druck/${itemId}`]}>
          <QueryClientProvider client={client}>
            <Routes>
              <Route
                path="/shop/druck/:itemId"
                element={<PrintDocumentPage />}
              />
            </Routes>
          </QueryClientProvider>
        </MemoryRouter>,
      );

    const sickHtml = renderPrint("sick-note");
    expect(sickHtml).toContain(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; Schneesturm",
    );
    expect(sickHtml).not.toContain("<script>alert");

    const parkingHtml = renderPrint("parking-permit");
    expect(parkingHtml).toContain("Cyber-Wagen 3000");

    const employeeHtml = renderPrint("employee");
    expect(employeeHtml).toContain("Meister der Förderband-Symmetrie");
  });
});

it("hält das fokussierte Dienstzeit-Popup über mehrere Ticks offen und schließt es mit Escape", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const client = makeClient();
  client.setDefaultOptions({ queries: { staleTime: Infinity } });
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  try {
    await act(async () =>
      root.render(
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <BalanceControl
              slug="tom"
              tafelnEnabled
              visible
              progress={{
                elapsed: 0,
                dailyLimitReached: false,
                receivedAt: Date.now(),
              }}
            />
          </MemoryRouter>
        </QueryClientProvider>,
      ),
    );
    const trigger = container.querySelector("button");
    await act(async () => trigger?.focus());
    const popup = container.querySelector("section");
    expect(popup?.textContent).toContain("120 s");
    for (const seconds of [119, 118, 117]) {
      await act(async () => {
        vi.advanceTimersByTime(1000);
      });
      expect(container.querySelector("section")).toBe(popup);
      expect(popup?.textContent).toContain(`${seconds} s`);
    }
    await act(async () =>
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })),
    );
    expect(container.querySelector("section")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  } finally {
    await act(async () => root.unmount());
    container.remove();
    client.clear();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("interpoliert Dienstzeit nur bis zum nächsten Serverimpuls", () => {
  const pulse = {
    elapsed: 45000,
    dailyLimitReached: false,
    receivedAt: 100000,
  };
  expect(dutyElapsed(pulse, 99000)).toBe(45000);
  expect(dutyElapsed(pulse, 105000)).toBe(50000);
  expect(dutyElapsed(pulse, 180000)).toBe(60000);
});

it("öffnet im Feed den Dialog „Coins schicken“ und setzt die feste Schreibweise ein", async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const onDraft = vi.fn();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        <CoinFeedAction
          profiles={[
            {
              id: 1,
              slug: "tom",
              name: "Tom",
              photo: "/team/tom.jpg",
              isAdmin: false,
              isFun: false,
            },
            {
              id: 2,
              slug: "grill",
              name: "Grill",
              photo: "/team/grill.jpg",
              isAdmin: false,
              isFun: false,
            },
          ]}
          currentProfileId={1}
          preferredSlug="grill"
          onDraft={onDraft}
        />,
      );
    });

    const trigger = Array.from(container.querySelectorAll("button")).find(
      (btn) => btn.textContent === "Coins schicken",
    );
    expect(trigger).toBeDefined();

    await act(async () => {
      trigger?.click();
    });

    const amountInput = document.body.querySelector<HTMLInputElement>(
      'input[type="number"]',
    );
    expect(amountInput).not.toBeNull();

    const submitBtn = Array.from(document.body.querySelectorAll("button")).find(
      (btn) => btn.textContent === "In Beitrag einsetzen",
    );
    expect(submitBtn?.disabled).toBe(true);

    await act(async () => {
      if (!amountInput) return;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(amountInput, "20");
      amountInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    expect(submitBtn?.disabled).toBe(false);

    await act(async () => {
      submitBtn?.click();
    });

    expect(onDraft).toHaveBeenCalledWith("@grill +20 Coins");
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
});

it("aktualisiert die Live-Vorschau im Gestaltungsdialog und blockiert leere Texte", async () => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const client = makeClient();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);

  try {
    await act(async () => {
      root.render(
        <QueryClientProvider client={client}>
          <ToastProvider>
            <TafelEditorDialog
              open
              onOpenChange={() => {}}
              entryId={7}
              format="m"
              buyerName="Tom"
              initialText="Erste Durchsage"
              initialDesign={defaultTafelDesign}
              expiresAt="2026-12-09T12:00:00.000Z"
            />
          </ToastProvider>
        </QueryClientProvider>,
      );
    });

    const preview = document.body.querySelector("[data-tafel-preview]");
    expect(preview).not.toBeNull();
    expect(preview?.textContent).toContain("Erste Durchsage");
    expect(preview?.getAttribute("data-tafel-color")).toBe("orange");

    // Farbe auf Blaupause, Muster auf Raster, Symbol auf Rakete umschalten
    await act(async () => {
      document.body
        .querySelector<HTMLButtonElement>(
          '[data-tafel-color-option="blueprint"]',
        )
        ?.click();
      document.body
        .querySelector<HTMLButtonElement>('[data-tafel-pattern-option="grid"]')
        ?.click();
      document.body
        .querySelector<HTMLButtonElement>('[data-tafel-icon-option="rocket"]')
        ?.click();
    });

    expect(preview?.getAttribute("data-tafel-color")).toBe("blueprint");
    expect(preview?.getAttribute("data-tafel-pattern")).toBe("grid");
    expect(preview?.getAttribute("data-tafel-icon")).toBe("rocket");

    // Text leeren -> Speichern-Knopf gesperrt
    const input = document.body.querySelector<HTMLInputElement>("input");
    const submitBtn = Array.from(document.body.querySelectorAll("button")).find(
      (btn) => btn.textContent === "Gestaltung speichern",
    );
    expect(input).not.toBeNull();
    expect(submitBtn?.disabled).toBe(false);

    await act(async () => {
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(input, "   ");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(submitBtn?.disabled).toBe(true);

    // Maskierung bei Sonderzeichen in Live-Vorschau
    await act(async () => {
      if (!input) return;
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      setter?.call(input, "<img src=x onerror=alert(1)>");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(preview?.innerHTML).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(preview?.innerHTML).not.toContain("<img ");
    expect(submitBtn?.disabled).toBe(false);
  } finally {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  }
});

function TabInspector() {
  const tabs = useProfileTabs();
  return (
    <div data-testid="registered-tabs">
      {tabs.map((tab) => tab.id).join(",")}
    </div>
  );
}

it("registriert Profil-Reiter abhängig von eigenem vs. fremdem Profil", async () => {
  async function renderTabsForAccount(account: Account) {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(coinKeys.board, SAMPLE_BOARD);
    client.setQueryData(coinKeys.account(account.slug), account);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={[`/profil/${account.slug}`]}>
            <QueryClientProvider client={client}>
              <ProfileTabsProvider>
                <CoinsProvider>
                  <TabInspector />
                </CoinsProvider>
              </ProfileTabsProvider>
            </QueryClientProvider>
          </MemoryRouter>,
        );
      });
      return (
        container.querySelector('[data-testid="registered-tabs"]')
          ?.textContent ?? ""
      );
    } finally {
      await act(async () => {
        root.unmount();
      });
      container.remove();
    }
  }

  // Eigenes Profil als Admin: alle 4 Coins-Reiter sichtbar
  expect(
    await renderTabsForAccount({
      ...SAMPLE_ACCOUNT,
      isOwn: true,
      canAdjust: true,
    }),
  ).toBe("muenzkonto,ueberweisen,kontoauszug,inventar");

  // Eigenes Profil als Nicht-Admin: kein Überweisen, aber Kontoauszug & Inventar
  expect(
    await renderTabsForAccount({
      ...SAMPLE_ACCOUNT,
      isOwn: true,
      canAdjust: false,
    }),
  ).toBe("muenzkonto,kontoauszug,inventar");

  // Fremdes Profil als Nicht-Admin: nur Münzkonto & Überweisen (Coins schicken), kein Kontoauszug/Inventar
  expect(
    await renderTabsForAccount({
      ...SAMPLE_ACCOUNT,
      slug: "grill",
      isOwn: false,
      canAdjust: false,
      statement: null,
    }),
  ).toBe("muenzkonto,ueberweisen");
});
