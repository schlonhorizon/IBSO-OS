// @vitest-environment jsdom
import type { SessionProfile } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { sessionQueryKey } from "../../core/auth/gate";
import { type Account, type Board, coinKeys } from "./api";
import { BoardPage } from "./board";
import { CoinsHubWidget, CoinsTileMetric } from "./hub";
import { manifest } from "./index";

const SESSION: SessionProfile = {
  id: 2,
  slug: "grill",
  name: "Grill",
  photo: "/team/grill.jpg",
  isAdmin: false,
  pinMustChange: false,
};

// Absichtlich unsortiert; Gleichstand bei „verdient“ wird über Guthaben entschieden.
const BOARD: Board = {
  ranking: [
    {
      slug: "grill",
      name: "Grill",
      photo: "",
      balance: 50,
      earned: 30,
      title: "A",
    },
    {
      slug: "tom",
      name: "Tom",
      photo: "",
      balance: 140,
      earned: 260,
      title: "B",
    },
    {
      slug: "ada",
      name: "Ada",
      photo: "",
      balance: 10,
      earned: 30,
      title: "C",
    },
  ],
  spotlights: [],
  cosmetics: [],
};

const ACCOUNT = {
  slug: "grill",
  name: "Grill",
  balance: 50,
  earned: 30,
} as Account;

function client() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(sessionQueryKey, SESSION);
  queryClient.setQueryData(coinKeys.account("grill"), ACCOUNT);
  queryClient.setQueryData(coinKeys.board, BOARD);
  return queryClient;
}

function render(node: React.ReactNode) {
  return renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client()}>{node}</QueryClientProvider>
    </MemoryRouter>,
  );
}

function rows(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  return [...doc.querySelectorAll("ol > li")];
}

describe("Coins: Hub-Beitrag", () => {
  it("meldet Widget und Kachel-Kennzahl über das Manifest an", () => {
    expect(manifest.hub?.widget).toBe(CoinsHubWidget);
    expect(manifest.hub?.tileMetric).toBe(CoinsTileMetric);
  });

  it("zeigt als Kennzahl den eigenen Kontostand", () => {
    expect(render(<CoinsTileMetric />)).toContain("50 Coins");
  });

  it("zeigt Kontostand, sortiert nach verdienten Coins und hebt das eigene Profil hervor", () => {
    const html = render(<CoinsHubWidget />);
    expect(html).toContain("Kontostand");
    expect(html).toMatch(/data-coins-hub-balance[^>]*>[\s\S]*?50 Coins/);

    const list = rows(html);
    expect(list.map((row) => row.querySelector("a")?.textContent)).toEqual([
      "Tom",
      "Grill",
      "Ada",
    ]);
    expect(list.map((row) => row.textContent)).toEqual([
      expect.stringContaining("260 Coins"),
      expect.stringContaining("30 Coins"),
      expect.stringContaining("30 Coins"),
    ]);
    const own = list.filter((row) => row.hasAttribute("data-coins-hub-own"));
    expect(own).toHaveLength(1);
    expect(own[0]?.querySelector("a")?.textContent).toBe("Grill");
    expect(own[0]?.getAttribute("aria-current")).toBe("true");
  });

  it("verlinkt Rangliste und Shop", () => {
    const html = render(<CoinsHubWidget />);
    expect(html).toContain('href="/muenztafel"');
    expect(html).toContain('href="/shop"');
  });

  it("stimmt in Reihenfolge und Zahlen mit der Münztafel überein", () => {
    const widgetRows = rows(render(<CoinsHubWidget />));
    const boardRows = rows(render(<BoardPage />));
    expect(boardRows).toHaveLength(widgetRows.length);
    widgetRows.forEach((row, index) => {
      const board = boardRows[index];
      expect(row.querySelector("a")?.textContent).toBe(
        board?.querySelector("a")?.textContent,
      );
      const earned = /Verdient · (\d+)/.exec(board?.textContent ?? "")?.[1];
      expect(row.textContent).toContain(`${earned} Coins`);
    });
  });
});
