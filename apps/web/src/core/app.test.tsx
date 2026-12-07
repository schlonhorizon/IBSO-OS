import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import type { WebModule } from "../modules";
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
  it("zeigt IBSO-OS und das erfolgreiche Ping-Ergebnis ohne eingehängte Module", () => {
    const html = renderApp(["/"], []);

    expect(html).toContain("IBSO-OS</h1>");
    expect(html).toContain("Server verbunden.");
    expect(html).toContain("MAINFRAME IBSO-01");
    expect(html).toContain('data-slot="tafel-control"');

    const headerStart = html.indexOf("<header");
    const headerEnd = html.indexOf("</header>");
    const headerHtml = html.slice(headerStart, headerEnd);
    expect(headerHtml).toContain('aria-label="Mainframe-Verbindung"');
    expect(headerHtml).toContain('aria-label="Benutzerkonto: Tom"');
    expect(headerHtml).toContain('data-slot="tafel-control"');
    expect(headerHtml).toContain("Zum hellen Modus wechseln");
    // Bedienelemente-Container darf auf 320 px umbrechen statt überzulaufen.
    expect(headerHtml).toContain(
      "ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-2 xl:ml-0",
    );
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

  it("hängt das Modul Normen in Shell-Navigation und Startroute ein", () => {
    const html = renderApp(["/"]);

    expect(html).toContain("Normtafel");
    expect(html).toContain("Verzeichnis");
    expect(html).toContain("+ Neue Norm");
    expect(html).toContain("MAINFRAME IBSO-01");
    expect(html).toContain('data-slot="tafel-control"');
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

  it("rendert MainframeStatus vollständig ohne truncate für Verbunden und Getrennt", () => {
    const connectedHtml = renderToStaticMarkup(
      <MainframeStatus overrideState={{ status: "connected", latencyMs: 7 }} />,
    );
    expect(connectedHtml).toContain("MAINFRAME IBSO-01");
    expect(connectedHtml).toContain("VERBUNDEN · 7 ms");
    expect(connectedHtml).toContain("fx-spin");
    expect(connectedHtml).toContain("text-success");
    expect(connectedHtml).toContain("w-[var(--mainframe-width-compact)]");
    expect(connectedHtml).toContain("lg:w-[var(--mainframe-width)]");
    expect(connectedHtml).not.toContain("fixed ");
    expect(connectedHtml).not.toContain("truncate");

    const disconnectedHtml = renderToStaticMarkup(
      <MainframeStatus overrideState={{ status: "disconnected" }} />,
    );
    expect(disconnectedHtml).toContain("MAINFRAME IBSO-01");
    expect(disconnectedHtml).toContain("VERBINDUNG GETRENNT");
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
      ["Bausteine", "/ui"],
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
    expect(shellHtml).not.toContain("Intern");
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
