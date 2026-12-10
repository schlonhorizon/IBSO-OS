// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ArchiveEntry, applyArchivedSave, archiveKey } from "./api";
import { ArchiveList, archiveEntryLabel } from "./archive-list";

const archive: ArchiveEntry[] = [
  {
    id: 7,
    uploadedAt: "2026-12-08T10:00:00.000Z",
    uploaderName: "Tom",
    savedAt: "2026-12-08T09:00:00.000Z",
    sessionName: "Neufabrik",
    playDurationSeconds: 7322,
    fileName: "Neu.sav",
    fileHash: "a".repeat(64),
  },
  {
    id: 3,
    uploadedAt: "2026-12-06T10:00:00.000Z",
    uploaderName: "Tom",
    savedAt: "2026-12-06T09:00:00.000Z",
    sessionName: "Altfabrik",
    playDurationSeconds: 3600,
    fileName: "Alt.sav",
    fileHash: "b".repeat(64),
  },
];

function render(activeId?: number, data: ArchiveEntry[] = archive) {
  const client = new QueryClient();
  client.setQueryData(archiveKey, data);
  return renderToStaticMarkup(
    <MemoryRouter>
      <QueryClientProvider client={client}>
        <ArchiveList activeId={activeId} />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

async function mount(activeId?: number) {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  const client = new QueryClient();
  client.setQueryData(archiveKey, archive);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={client}>
          <ArchiveList activeId={activeId} />
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

describe("Spielstand-Archiv im Planer", () => {
  it("beschriftet Einträge mit Sitzung, Speicherzeitpunkt und Spielzeit", () => {
    const label = archiveEntryLabel(archive[0], false);
    expect(label).toMatch(
      /^Neufabrik · \d{2}\.\d{2}\.2026, \d{2}:\d{2} · 2 h 2 min$/,
    );
    expect(
      archiveEntryLabel(
        { ...archive[1], sessionName: "RECO6", playDurationSeconds: 162_000 },
        false,
      ),
    ).toMatch(/^RECO6 · \d{2}\.\d{2}\.2026, \d{2}:\d{2} · 45 h 0 min$/);
  });

  it("markiert nur den aktiven Stand", () => {
    expect(archiveEntryLabel(archive[1], true)).toContain("Altfabrik (aktiv)");
    expect(archiveEntryLabel(archive[0], false)).not.toContain("(aktiv)");
  });

  it("zeigt den aktiven Stand im Auswahlfeld vorausgewählt", async () => {
    const { container, unmount } = await mount(3);
    const trigger = container.querySelector('button[role="combobox"]');
    expect(trigger?.textContent).toMatch(/^Altfabrik \(aktiv\) · /);
    expect(container.textContent).not.toContain("Neufabrik");
    expect(container.querySelector('a[href="/spielstand"]')).not.toBeNull();
    unmount();
  });

  it("fordert ohne aktiven Stand zur Auswahl auf", async () => {
    const { container, unmount } = await mount(undefined);
    expect(
      container.querySelector('button[role="combobox"]')?.textContent,
    ).toBe("Stand wählen …");
    unmount();
  });

  it("zeigt einen Hinweis bei leerem Archiv", () => {
    expect(render(undefined, [])).toContain("Noch kein Spielstand im Archiv.");
  });
});

describe("applyArchivedSave", () => {
  const snapshot = { sessionName: "Neufabrik" };

  it("lädt den Archivstand und übergibt dessen Snapshot an die Planer-Route", async () => {
    const calls: { url: string; method: string; body?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(new URL(String(input), "http://x"), init);
        calls.push({
          url: new URL(request.url).pathname,
          method: request.method,
          body: init?.body ? String(init.body) : undefined,
        });
        return request.method === "GET"
          ? Response.json({ save: { id: 7, snapshot } })
          : Response.json({ entries: [], lastUpload: undefined });
      }),
    );
    await applyArchivedSave(7);
    expect(calls.map((call) => `${call.method} ${call.url}`)).toEqual([
      "GET /api/spielstand/saves/7",
      "PUT /api/planer/progress/save/7",
    ]);
    expect(JSON.parse(calls[1]?.body ?? "{}")).toEqual(snapshot);
  });

  it("meldet einen gelöschten Archivstand, ohne den Planer zu ändern", async () => {
    const fetchMock = vi.fn(async () =>
      Response.json(
        {
          error: {
            code: "save_not_found",
            message: "Spielstand nicht gefunden.",
          },
        },
        { status: 404 },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);
    await expect(applyArchivedSave(9)).rejects.toThrow(
      "Spielstand nicht gefunden.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
