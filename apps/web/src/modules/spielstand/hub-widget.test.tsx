// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSave, stats } from "./fixture";

const api = vi.hoisted(() => ({ fetchArchive: vi.fn(), fetchSave: vi.fn() }));
vi.mock("./api", () => ({ ...api, archiveKey: ["spielstand", "archiv"] }));

import { SpielstandHubWidget, SpielstandTileMetric } from "./hub-widget";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const older = makeSave(1, {
  savedAt: "2026-12-01T10:00:00.000Z",
  playDurationSeconds: 3600 * 40,
});
const newer = makeSave(2, {
  savedAt: "2026-12-07T10:00:00.000Z",
  playDurationSeconds: 3600 * 45 + 600,
  snapshot: {
    ...makeSave(2).snapshot,
    hubMilestones: Array.from({ length: 36 }, (_, i) => `S_${i}_C`),
  },
  stats: {
    ...stats,
    players: stats.players.map((player, index) => ({
      ...player,
      buildingTotal: player.buildingTotal + (index === 1 ? 25 : 0),
    })),
  },
});

let host: HTMLDivElement;
let unmount: () => void;

async function settle() {
  for (let i = 0; i < 6; i++)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

async function show(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter>{ui}</MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  unmount = () => act(() => root.unmount());
  await settle();
}

function mockArchive(...saves: Array<typeof older>) {
  api.fetchArchive.mockResolvedValue(saves);
  api.fetchSave.mockImplementation(async (id: string) =>
    saves.find((save) => String(save.id) === id),
  );
}

beforeEach(() => vi.clearAllMocks());
afterEach(() => {
  unmount();
  host.remove();
});

describe("Hub-Widget Spielstand", () => {
  it("zeigt mit zwei Ständen die Unterschiede und den Fortschritt", async () => {
    mockArchive(older, newer);
    await show(<SpielstandHubWidget />);
    const text = host.textContent ?? "";
    expect(text).toContain("Seit der letzten Sitzung");
    expect(text).toContain("+25");
    expect(text).toContain("+3"); // Meilensteine 33 → 36
    expect(text).toContain("+5 h 10 min");
    expect(text).toContain("Meiste neue Gebäude: Spieler B");
    expect(text).toContain("36/48");
    expect(
      host.querySelector('[role="progressbar"]')?.getAttribute("aria-valuenow"),
    ).toBe("36");
    expect(text).toContain("Stufe 6");
    expect(host.querySelector("a")?.getAttribute("href")).toBe("/spielstand");
  });

  it("zeigt mit einem Stand einen freundlichen Hinweis", async () => {
    mockArchive(newer);
    await show(<SpielstandHubWidget />);
    expect(host.textContent).toContain("erst ein Spielstand");
    expect(host.textContent).toContain("Spielfortschritt");
  });

  it("zeigt ohne Stand einen Leerzustand", async () => {
    mockArchive();
    await show(<SpielstandHubWidget />);
    expect(host.textContent).toContain("Noch kein Spielstand");
  });

  it("zeigt Fehler des Archivs", async () => {
    api.fetchArchive.mockRejectedValue(new Error("Archiv kaputt"));
    await show(<SpielstandHubWidget />);
    expect(host.textContent).toContain("Archiv kaputt");
  });

  it("Kachel-Kennzahl nennt die Spielzeit des neuesten Stands", async () => {
    mockArchive(older, newer);
    await show(<SpielstandTileMetric />);
    expect(host.textContent).toBe("Spielzeit 45 h");
  });
});
