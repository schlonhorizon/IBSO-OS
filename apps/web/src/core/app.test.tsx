import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { WebModule } from "../modules";
import { FeedLogo } from "../ui";
import { App } from "./app";
import { sessionQueryKey } from "./auth/gate";
import { MainframeStatus } from "./mainframe-status";
import { buildNavEntries, collectRoutePaths, Shell } from "./shell";
import { ThemeProvider } from "./theme";

function DummyIcon() {
  return null;
}

let lastObservedRoutes: ReadonlySet<string> | undefined;

function RouteObserverProvider({
  children,
  availableRoutes,
}: {
  children: ReactNode;
  availableRoutes: ReadonlySet<string>;
}) {
  lastObservedRoutes = availableRoutes;
  return <>{children}</>;
}

function renderApp(
  initialEntries: string[] = ["/"],
  customModules?: readonly WebModule[],
) {
  const client = new QueryClient();
  client.setQueryData(["ping"], { status: "ok" });
  client.setQueryData(sessionQueryKey, {
    id: 1,
    slug: "tom",
    name: "Tom",
    photo: "/team/tom.jpg",
    isAdmin: false,
    pinMustChange: false,
  });

  return renderToStaticMarkup(
    <MemoryRouter initialEntries={initialEntries}>
      <QueryClientProvider client={client}>
        <App modules={customModules} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("App & Shell", () => {
  it("zeigt auf / den Hub mit Datumszeile und Begrüßung, Mainframe-Status nur in der Kopfleiste, ohne eingehängte Module", () => {
    const html = renderApp(["/"], []);

    expect(html).toMatch(
      /Lagebericht vom <time dateTime="\d{4}-\d{2}-\d{2}">[^<]+<\/time>/,
    );
    expect(html).toMatch(/<h1[^>]*>Guten (Morgen|Tag|Abend), Tom<\/h1>/);
    expect(html).not.toContain('data-slot="mainframe-line"');
    expect(html).toContain("Noch keine Apps eingehängt");
    expect(html).not.toContain("Meldungen der Apps");
    expect(html).toContain("MAINFRAME IBSO-01");
    expect(html).toContain('data-slot="tafel-control"');
    expect(html).toContain(
      "© 2026 IBSO™ – Intergalaktische Baustandard Organisation. Alle Rechte vorbehalten.",
    );
    expect(html).toContain('href="/ui"');
    expect(html).not.toContain("Massage-2(A-B)b");

    const headerStart = html.indexOf("<header");
    const headerEnd = html.indexOf("</header>");
    const headerHtml = html.slice(headerStart, headerEnd);
    const mainframePos = headerHtml.indexOf(
      'aria-label="Mainframe-Verbindung"',
    );
    const accountPos = headerHtml.indexOf('aria-label="Benutzerkonto: Tom"');
    const tafelPos = headerHtml.indexOf('data-slot="tafel-control"');
    const themePos = headerHtml.indexOf("Zum hellen Modus wechseln");
    const mobileMenuPos = headerHtml.indexOf(
      'aria-label="Alle Apps und Menü öffnen"',
    );
    const navPos = headerHtml.indexOf('aria-label="Hauptnavigation"');

    expect(mainframePos).toBeGreaterThan(-1);
    expect(accountPos).toBeGreaterThan(mainframePos);
    expect(tafelPos).toBeGreaterThan(accountPos);
    expect(themePos).toBeGreaterThan(tafelPos);
    expect(mobileMenuPos).toBeGreaterThan(themePos);
    // Zeile 2 (Hauptmenü) folgt nach Zeile 1 (Systemleiste).
    expect(navPos).toBeGreaterThan(mobileMenuPos);
  });

  it("rendert Tafeln nicht vor abgeschlossener Anmeldung (Login und Erst-PIN)", () => {
    for (const sessionData of [
      null,
      {
        id: 1,
        slug: "tom",
        name: "Tom",
        photo: "/team/tom.jpg",
        isAdmin: false,
        pinMustChange: true,
      },
    ]) {
      const client = new QueryClient();
      client.setQueryData(sessionQueryKey, sessionData);

      const html = renderToStaticMarkup(
        <MemoryRouter initialEntries={["/"]}>
          <QueryClientProvider client={client}>
            <App />
          </QueryClientProvider>
        </MemoryRouter>,
      );

      expect(html).not.toContain('data-slot="tafel-control"');
      expect(html).not.toContain("tafel-mast");
      expect(html).not.toContain("tafel-laufband");
      expect(html).not.toContain("tafel-einblendung");
    }
  });

  it("hängt das Modul Normen in die Shell-Navigation ein und legt die Normtafel auf /normen", () => {
    const html = renderApp(["/"]);

    const navStart = html.indexOf('aria-label="Hauptnavigation"');
    const navEnd = html.indexOf("</nav>", navStart);
    const navHtml = html.slice(navStart, navEnd);
    const order = [
      "Alle Apps",
      "Normensystem",
      "Mitglieder",
      "Konstruktion",
      "+ Neu",
    ].map((label) => navHtml.indexOf(label));

    expect(order[0]).toBeGreaterThan(-1);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    expect(navHtml).not.toContain("Bausteine");
    expect(navHtml).not.toContain('href="/planer"');
    expect(navHtml).not.toContain('href="/werke"');
    expect(html).toContain('aria-label="Feed"');
    expect(html).toContain('href="/feed"');

    const footerStart = html.indexOf("<footer");
    const footerHtml = html.slice(footerStart);
    expect(footerHtml).toContain("Bausteine");
    expect(footerHtml).toContain('href="/ui"');

    expect(html).toContain("MAINFRAME IBSO-01");
    expect(html).toContain('data-slot="tafel-control"');

    // „/“ gehört dem Hub: Kachel „Normen“ führt auf die Normtafel unter /normen.
    expect(html).toMatch(/<a data-hub-tile="normen"[^>]*href="\/normen"/);
    // Feed hat keinen Navigationseintrag, aber über hub.tile eine Kachel auf /feed.
    for (const id of ["spielstand", "team", "coins", "planer", "werke"]) {
      expect(html).toContain(`data-hub-tile="${id}"`);
    }
    expect(html).toMatch(/<a data-hub-tile="feed"[^>]*href="\/feed"/);
    expect(html).not.toContain('data-hub-tile="tafeln"');
    expect(renderApp(["/normen"])).toContain("Normtafel wird geladen");
    expect(renderApp(["/normen"])).not.toContain("Lagebericht vom");
  });

  it("markiert Übersicht als aktiv auf /, Normensystem auf /normen und /verzeichnis und Mitglieder auf /team", () => {
    const hubHtml = renderApp(["/"]);
    const hubNavStart = hubHtml.indexOf('aria-label="Hauptnavigation"');
    const hubNav = hubHtml.slice(
      hubNavStart,
      hubHtml.indexOf("</nav>", hubNavStart),
    );
    expect(hubNav).toMatch(/aria-current="page"[^>]*href="\/"[^>]*>Übersicht/);
    expect(hubNav).not.toMatch(
      /<button[^>]*border-neon[^>]*><span>Normensystem<\/span>/,
    );

    for (const path of ["/normen", "/verzeichnis"]) {
      const html = renderApp([path]);
      const navStart = html.indexOf('aria-label="Hauptnavigation"');
      const navEnd = html.indexOf("</nav>", navStart);
      const navHtml = html.slice(navStart, navEnd);
      expect(navHtml).toMatch(
        /<button[^>]*border-neon[^>]*><span>Normensystem<\/span>/,
      );
    }

    const teamHtml = renderApp(["/team"]);
    const navStart = teamHtml.indexOf('aria-label="Hauptnavigation"');
    const navEnd = teamHtml.indexOf("</nav>", navStart);
    const navHtml = teamHtml.slice(navStart, navEnd);
    expect(navHtml).not.toMatch(
      /<button[^>]*border-neon[^>]*><span>Normensystem<\/span>/,
    );
    expect(navHtml).toMatch(
      /<button[^>]*border-neon[^>]*><span>Mitglieder<\/span>/,
    );
    // Team, Rangliste und Shop stehen nur im Dropdown, nicht in der Reihe.
    expect(navHtml).not.toContain('href="/team"');
  });

  it("rendert die Bausteine-Übersicht /ui mit allen Varianten", () => {
    const html = renderApp(["/ui"]);

    expect(html).toContain("Bausteine &amp; Tokens");
    expect(html).toContain("Entwurf");
    expect(html).toContain("Gültig");
    expect(html).toContain("Zurückgezogen");
    expect(html).toContain("IBSO-100");
    expect(html).toContain("IBSO-000");
    expect(html).toContain("Panel mit blauer Kante");
    expect(html).toContain("Ausführliche Begründung (Standard)");
    expect(html).toContain("bg-success text-on-success");
    expect(html).toContain('id="demo-code"');
    expect(html).toContain('aria-describedby="demo-code-hint"');
    expect(html).toContain('aria-describedby="demo-error-error"');
    expect(html).toContain('aria-errormessage="demo-error-error"');
    expect(html).toContain("PIN-Eingabe");
    expect(html).toContain("Lade-, Fehler- &amp; Leerzustände");
    expect(html).toContain("Aufklappbare Bereiche");
    expect(html).toContain("Mainframe-Anzeige");
    expect(html).toContain("VERBUNDEN · 23 ms");
    expect(html).toContain("VERBINDUNG GETRENNT");
    expect(html).toContain('aria-label="Meldungen (F8)"');
    expect(html).toContain("Menü, Kennzahlen &amp; Balken");
    expect(html).toContain("Dropdown-Menü");
    expect(html).toContain("Balkenanzeige");
    expect(html).toContain("Kennzahlraster");
  });

  it("rendert MainframeStatus inhaltsangepasst ohne truncate und mobil nur als Ring", () => {
    const connectedHtml = renderToStaticMarkup(
      <MainframeStatus overrideState={{ status: "connected", latencyMs: 7 }} />,
    );
    expect(connectedHtml).toContain("MAINFRAME IBSO-01 · VERBUNDEN · 7 ms");
    expect(connectedHtml).toContain(
      'data-sizer="MAINFRAME IBSO-01 · VERBINDUNG GETRENNT"',
    );
    expect(connectedHtml).toContain("fx-spin");
    expect(connectedHtml).toContain("text-success");
    expect(connectedHtml).toContain("w-[var(--mainframe-width-compact)]");
    expect(connectedHtml).toContain("lg:w-auto");
    expect(connectedHtml).not.toContain("fixed ");
    expect(connectedHtml).not.toContain("truncate");

    const disconnectedHtml = renderToStaticMarkup(
      <MainframeStatus overrideState={{ status: "disconnected" }} />,
    );
    expect(disconnectedHtml).toContain(
      "MAINFRAME IBSO-01 · VERBINDUNG GETRENNT",
    );
    expect(disconnectedHtml).toContain("text-danger");
    expect(disconnectedHtml).toContain("border-danger");
    expect(disconnectedHtml).not.toContain("fx-spin");
    expect(disconnectedHtml).not.toContain("truncate");
  });

  it("zeigt bei unbekannten Pfaden eine 404-Meldung", () => {
    const html = renderApp(["/gibt-es-nicht"]);

    expect(html).toContain("404");
    expect(html).toContain("Zur Übersicht");
  });

  it("baut die Navigation sortiert aus den Web-Manifesten", () => {
    const sampleModules: WebModule[] = [
      {
        id: "team",
        title: "Team",
        icon: DummyIcon,
        routes: [{ path: "/team", element: null }],
        menu: { label: "Team", order: 2 },
      },
      {
        id: "feed",
        title: "Feed",
        icon: DummyIcon,
        routes: [{ path: "/feed", element: null }],
        nav: { label: "Feed", order: 3 },
      },
      {
        id: "hidden",
        title: "Intern",
        icon: DummyIcon,
        routes: [{ path: "/intern", element: null }],
      },
      {
        id: "normen",
        title: "Normen",
        icon: DummyIcon,
        routes: [{ path: "/", element: null }],
        menu: { label: "Normtafel", order: 1 },
      },
    ];

    const entries = buildNavEntries(sampleModules);
    expect(entries.map((entry) => [entry.label, entry.to])).toEqual([
      ["Normtafel", "/"],
      ["Team", "/team"],
      ["Feed", "/feed"],
    ]);

    const shellHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/team"]}>
        <ThemeProvider initialTheme="dark">
          <Shell modules={sampleModules}>
            <div>Inhalt</div>
          </Shell>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(shellHtml).toContain("Normtafel");
    expect(shellHtml).toContain("Team");
    expect(shellHtml).toContain("Feed");
    expect(shellHtml).not.toContain("Intern");
  });

  it("zeigt bei mehr als 6 Apps die ersten 6 Einträge plus „Alle Apps“ in Zeile 2", () => {
    const manyModules: WebModule[] = Array.from({ length: 7 }, (_, idx) => ({
      id: `app-${idx + 1}`,
      title: `App ${idx + 1}`,
      icon: DummyIcon,
      routes: [{ path: idx === 0 ? "/" : `/app-${idx + 1}`, element: null }],
      nav: { label: `App ${idx + 1}`, order: idx + 1 },
    }));

    const shellHtml = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <ThemeProvider initialTheme="dark">
          <Shell modules={manyModules}>
            <div>Inhalt</div>
          </Shell>
        </ThemeProvider>
      </MemoryRouter>,
    );

    const navStart = shellHtml.indexOf('aria-label="Hauptnavigation"');
    const measureStart = shellHtml.indexOf("data-measure-item", navStart);
    const visibleNavHtml = shellHtml.slice(navStart, measureStart);

    expect(visibleNavHtml).toContain("App 1");
    expect(visibleNavHtml).toContain("App 6");
    expect(visibleNavHtml).not.toContain("App 7");
    expect(visibleNavHtml).toContain("Alle Apps");
  });

  it("setzt „Alle Apps“ an den Anfang und fasst Gruppen-Einträge datengetrieben in ein Dropdown am Reihenende", () => {
    const groupModules: WebModule[] = [
      {
        id: "a",
        title: "A",
        icon: DummyIcon,
        routes: [{ path: "/", element: null }],
        nav: { label: "Erste", order: 1 },
      },
      {
        id: "b",
        title: "B",
        icon: DummyIcon,
        routes: [{ path: "/b", element: null }],
        nav: { label: "Gruppe B", order: 2, group: "members" },
      },
      {
        id: "c",
        title: "C",
        icon: DummyIcon,
        routes: [{ path: "/c", element: null }],
        menuItems: [
          { to: "/c", label: "Gruppe C", order: 3, group: "members" },
          { to: "/neu", label: "Rechts", order: 90, position: "right" },
        ],
      },
      {
        id: "d",
        title: "D",
        icon: DummyIcon,
        routes: [{ path: "/d", element: null }],
        nav: { label: "Letzte", order: 4 },
      },
    ];

    const entries = buildNavEntries(groupModules);
    expect(entries.map((entry) => entry.label)).toEqual([
      "Erste",
      "Letzte",
      "Mitglieder",
      "Rechts",
    ]);
    expect(entries[2]?.items?.map((sub) => sub.label)).toEqual([
      "Gruppe B",
      "Gruppe C",
    ]);

    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/c"]}>
        <ThemeProvider initialTheme="dark">
          <Shell modules={groupModules}>
            <div>Inhalt</div>
          </Shell>
        </ThemeProvider>
      </MemoryRouter>,
    );
    const navStart = html.indexOf('aria-label="Hauptnavigation"');
    const nav = html.slice(
      navStart,
      html.indexOf("data-measure-item", navStart),
    );
    expect(nav.indexOf("Alle Apps")).toBeGreaterThan(-1);
    expect(nav.indexOf("Alle Apps")).toBeLessThan(nav.indexOf("Erste"));
    expect(nav.indexOf("Letzte")).toBeLessThan(nav.indexOf("Mitglieder"));
    // Aktiver Zustand des Auslösers auf einer Gruppen-Seite.
    expect(nav).toMatch(/<button[^>]*fx-glow-active[^>]*>.*?Mitglieder/s);
  });

  it("rendert das Feed-Logo dekorativ vor der Beschriftung", () => {
    const logoModules: WebModule[] = [
      {
        id: "feed",
        title: "Feed",
        icon: DummyIcon,
        routes: [{ path: "/feed", element: null }],
        nav: { label: "Feed", order: 1, logo: FeedLogo },
      },
    ];
    const html = renderToStaticMarkup(
      <MemoryRouter initialEntries={["/"]}>
        <ThemeProvider initialTheme="dark">
          <Shell modules={logoModules}>
            <div>Inhalt</div>
          </Shell>
        </ThemeProvider>
      </MemoryRouter>,
    );
    expect(html).toMatch(
      /<a[^>]*href="\/feed"[^>]*><svg[^>]*aria-hidden="true"/,
    );
  });

  it("sammelt Routen ohne Wildcards und reicht availableRoutes an Shell-Provider weiter", () => {
    const collected = collectRoutePaths([
      { path: "/", element: null },
      { path: "/ui", element: null },
      {
        path: "/verzeichnis",
        element: null,
        children: [{ path: ":code", element: null }],
      },
      { path: "/profil/:slug", element: null },
      { path: "*", element: null },
    ]);

    expect(collected).toEqual(
      new Set([
        "/",
        "/ui",
        "/verzeichnis",
        "/verzeichnis/:code",
        "/profil/:slug",
      ]),
    );

    lastObservedRoutes = undefined;
    const providerModules: WebModule[] = [
      {
        id: "normen",
        title: "Normen",
        icon: DummyIcon,
        routes: [
          { path: "/verzeichnis", element: null },
          { path: "/neu", element: null },
        ],
      },
      {
        id: "observer",
        title: "Observer",
        icon: DummyIcon,
        routes: [],
        shell: {
          Provider: RouteObserverProvider,
        },
      },
    ];

    renderToStaticMarkup(
      <MemoryRouter>
        <ThemeProvider initialTheme="dark">
          <Shell modules={providerModules}>
            <div>Inhalt</div>
          </Shell>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(lastObservedRoutes).toEqual(
      new Set(["/", "/ui", "/verzeichnis", "/neu"]),
    );
  });
});
