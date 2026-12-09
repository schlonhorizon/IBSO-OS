// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeSave } from "./fixture";

const saves = {
  1: makeSave(1, {
    savedAt: "2026-12-01T10:00:00.000Z",
    sessionName: "Alte Sitzung",
  }),
  2: makeSave(2, {
    savedAt: "2026-12-07T10:00:00.000Z",
    sessionName: "Neue Sitzung",
  }),
  3: makeSave(3, { savedAt: "2026-11-20T10:00:00.000Z", stats: null }),
};
const api = vi.hoisted(() => ({
  fetchArchive: vi.fn(),
  fetchSave: vi.fn(),
  removeSave: vi.fn(),
  uploadSave: vi.fn(),
}));
vi.mock("./api", () => ({
  ...api,
  archiveKey: ["spielstand", "archiv"],
}));
vi.mock("../../core/savegame/save-upload", () => ({
  SaveUploadPanel: () => <h2>Spielstände hochladen</h2>,
}));

import { SavePage } from "./page";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let unmount: () => void;

async function settle() {
  for (let i = 0; i < 6; i++)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
}

async function open(path = "/spielstand") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/spielstand" element={<SavePage />} />
            <Route path="/spielstand/:id" element={<SavePage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  unmount = () => act(() => root.unmount());
  await settle();
}

const tab = (name: string) =>
  [...host.querySelectorAll('[role="tab"]')].find(
    (el) => el.textContent === name,
  ) as HTMLElement;

async function pick(name: string) {
  act(() => {
    const target = tab(name);
    target.dispatchEvent(
      new MouseEvent("mousedown", { bubbles: true, button: 0 }),
    );
    target.focus();
  });
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-12T10:00:00.000Z"));
  api.fetchArchive.mockResolvedValue(Object.values(saves));
  api.fetchSave.mockImplementation(async (id: string) => {
    const save = saves[Number(id) as 1 | 2 | 3];
    if (!save) throw new Error("Nicht gefunden.");
    return save;
  });
});
afterEach(() => {
  vi.useRealTimers();
  unmount();
  host.remove();
  vi.clearAllMocks();
});

describe("Spielstand-Seite", () => {
  it("zeigt sechs Tabs und standardmäßig den neuesten Stand nach Speicherzeitpunkt", async () => {
    await open();
    expect(
      [...host.querySelectorAll('[role="tab"]')].map((el) => el.textContent),
    ).toEqual([
      "Überblick",
      "Bauwerke",
      "Sammeln und Kampf",
      "Spieler",
      "Archiv",
      "Zeitverlauf",
    ]);
    expect(api.fetchSave).toHaveBeenCalledWith("2", expect.anything());
    expect(host.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-07T10:00:00.000Z",
    );
    expect(host.textContent).toContain("Neue Sitzung");
    expect(host.textContent).toContain("Spielzeit");
    expect(tab("Überblick").getAttribute("aria-selected")).toBe("true");
  });

  it("macht einen veralteten Stand sichtbar", async () => {
    await open();
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      "kein neuer Stand",
    );
  });

  it("wechselt über die Archivliste und aktualisiert Status und Tabs", async () => {
    await open();
    await pick("Archiv");
    const link = [...host.querySelectorAll("a")].find(
      (el) => el.textContent === "Stand 1.sav",
    ) as HTMLElement;
    act(() => link.click());
    await settle();
    expect(host.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-01T10:00:00.000Z",
    );
    expect(host.textContent).toContain("Nicht der neueste");
    expect(tab("Archiv").getAttribute("aria-selected")).toBe("true");
    await pick("Überblick");
    expect(api.fetchSave).toHaveBeenCalledWith("1", expect.anything());
    expect(host.textContent).toContain("Alte Sitzung");
  });

  it("zeigt ab zwei Ständen den Zeitverlauf und lässt den Stand per Klick wechseln", async () => {
    await open();
    await pick("Zeitverlauf");
    // Stand 3 hat keine Statistik und fehlt im Verlauf.
    expect(host.textContent).toContain("2 von 2 Messpunkten");
    expect(host.textContent).toContain("1 Stand ohne Statistik");
    const figure = host.querySelector(
      'figure[aria-label^="Gebäude gesamt über die Zeit."]',
    );
    const buttons = figure?.querySelectorAll('svg g[role="button"]') ?? [];
    expect(buttons).toHaveLength(2);
    act(() =>
      (buttons[0] as HTMLElement).dispatchEvent(
        new MouseEvent("click", { bubbles: true }),
      ),
    );
    await settle();
    expect(host.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-01T10:00:00.000Z",
    );
    expect(tab("Überblick").getAttribute("aria-selected")).toBe("true");
  });

  it("zeigt bei nur einem Stand den freundlichen Hinweis", async () => {
    api.fetchArchive.mockResolvedValueOnce([saves[1]]);
    await open();
    await pick("Zeitverlauf");
    expect(host.textContent).toContain("Ab zwei Spielständen verfügbar");
  });

  it("zeigt bei Altbestand ohne Statistik einen Hinweis statt Diagrammen", async () => {
    await open("/spielstand/3?tab=bauwerke");
    expect(host.textContent).toContain("Keine Statistik");
  });

  it("zeigt Leer-, Lade- und Fehlerzustand", async () => {
    api.fetchArchive.mockResolvedValueOnce([]);
    await open();
    expect(host.textContent).toContain("Noch kein Spielstand");
    unmount();
    host.remove();

    api.fetchArchive.mockReturnValueOnce(new Promise(() => {}));
    await open();
    expect(host.textContent).toContain("Archiv wird geladen");
    unmount();
    host.remove();

    api.fetchArchive.mockRejectedValueOnce(
      new Error("Server nicht erreichbar."),
    );
    await open();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "Server nicht erreichbar.",
    );
  });

  it("zeigt Fehler beim Laden eines Spielstands im Tab", async () => {
    api.fetchSave.mockRejectedValue(new Error("Spielstand fehlt."));
    await open();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(
      "Spielstand fehlt.",
    );
  });
});
