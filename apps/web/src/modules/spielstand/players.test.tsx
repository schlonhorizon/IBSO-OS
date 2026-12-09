// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { stats } from "./fixture";
import { PlayerCard } from "./player-card";
import { PlayersTab } from "./players-tab";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const hosts: HTMLElement[] = [];
const roots: Root[] = [];
function render(element: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(element));
  return host;
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  for (const host of hosts.splice(0)) host.remove();
});

const [anna, ben] = stats.players;

describe("PlayerCard", () => {
  it("zeigt Gebäude, Gebiete, ADA-Meldungen und Minispiel mit Zahlen", () => {
    const host = render(
      <PlayerCard
        player={anna as NonNullable<typeof anna>}
        tone={0}
        buildingsTotal={5200}
        areasTotal={4}
        adaTotal={2}
        points={614}
        rank={2}
      />,
    );
    expect(host.querySelector("h3")?.textContent).toBe("Spieler A");
    const bars = [...host.querySelectorAll('[role="progressbar"]')].map((el) =>
      el.getAttribute("aria-label"),
    );
    expect(bars).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Anteil an allen Gebäuden: 2.400 von 5.200"),
        "Besuchte Gebiete: 2 von 4",
        "ADA-Meldungen: 2 von 2",
      ]),
    );
    expect(host.textContent).toContain("614 Punkte · Platz 2");
    expect(host.textContent).toContain("46,2 %");
  });

  it("zeigt einen Strich ohne Minispiel-Eintrag", () => {
    const host = render(
      <PlayerCard
        player={ben as NonNullable<typeof ben>}
        tone={1}
        buildingsTotal={0}
        areasTotal={0}
        adaTotal={0}
      />,
    );
    expect(host.querySelector("dl > div:last-child dd")?.textContent).toBe("–");
  });
});

describe("Tab Spieler", () => {
  it("zeigt je Spieler eine Karte, Stapelbalken, Rangliste und Vergleich", () => {
    const host = render(<PlayersTab stats={stats} />);
    expect(
      [...host.querySelectorAll("h3")].map((el) => el.textContent),
    ).toEqual(["Spieler A", "Spieler B", "Spieler C", "Spieler D"]);
    const figures = [...host.querySelectorAll("figure[aria-label]")].map((el) =>
      el.getAttribute("aria-label"),
    );
    expect(figures.some((text) => text?.startsWith("Gebäude je Bautyp"))).toBe(
      true,
    );
    const ranking = figures.find((text) => text?.startsWith("Rangliste"));
    expect(ranking).toContain("Spieler C 950");
    const row = host.querySelector(
      'table[aria-label="Spielervergleich"] tbody tr',
    );
    expect(row?.textContent).toBe("Spieler A2.40022614");
  });

  it("meldet fehlende Spieler", () => {
    const host = render(<PlayersTab stats={{ ...stats, players: [] }} />);
    expect(host.textContent).toContain("keine Spieler");
  });
});

describe("Zuordnung", () => {
  const assignments = [
    {
      playerId: 1,
      profile: { slug: "tom", name: "Tom", photo: "/team/tom.jpg" },
    },
    { playerId: 2, profile: null },
    { playerId: null, profile: null },
    { playerId: null, profile: null },
  ];

  it("zeigt Profilname statt Spielname und den Spielnamen als Zusatz", () => {
    const host = render(<PlayersTab stats={stats} assignments={assignments} />);
    const titles = [...host.querySelectorAll("h3")].map((el) => el.textContent);
    expect(titles).toEqual(["Tom", "Spieler B", "Spieler C", "Spieler D"]);
    expect(host.textContent).toContain("Spielname: Spieler A");
    expect(host.textContent).not.toContain("Spielname: Spieler B");
    const row = host.querySelector(
      'table[aria-label="Spielervergleich"] tbody tr',
    );
    expect(row?.textContent).toContain("Tom");
    expect(row?.textContent).toContain("Spielname: Spieler A");
  });

  it("bietet Nicht-Admins keine Auswahl", () => {
    const host = render(<PlayersTab stats={stats} assignments={assignments} />);
    expect(host.querySelector('[role="combobox"]')).toBeNull();
  });

  it("bietet Admins je Spieler mit Schlüssel eine Auswahl", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    const host = render(
      <QueryClientProvider client={client}>
        <PlayersTab stats={stats} assignments={assignments} canAssign />
      </QueryClientProvider>,
    );
    expect(
      [...host.querySelectorAll('[role="combobox"]')].map((el) =>
        el.getAttribute("aria-label"),
      ),
    ).toEqual([
      "Profil zuordnen für Spieler A",
      "Profil zuordnen für Spieler B",
    ]);
  });
});
