import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type ArchiveEntry, applyArchivedSave, archiveKey } from "./api";
import { ArchiveList } from "./archive-list";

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

afterEach(() => vi.unstubAllGlobals());

describe("Spielstand-Archiv im Planer", () => {
  it("listet jeden Eintrag mit Speicherzeitpunkt, Sitzung und Spielzeit", () => {
    const html = render(7);
    expect(html).toContain("Neufabrik");
    expect(html).toContain("Altfabrik");
    expect(html).toContain('dateTime="2026-12-08T09:00:00.000Z"');
    expect(html).toContain('dateTime="2026-12-06T09:00:00.000Z"');
    expect(html).toContain("2 h 2 min 2 s");
    expect(html).toContain("1 h 0 min 0 s");
    expect(html).toContain('href="/spielstand"');
  });

  it("markiert nur den aktiven Stand", () => {
    const html = render(3);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html.match(/aria-pressed="false"/g)).toHaveLength(1);
    expect(html.indexOf("Altfabrik (aktiv)")).toBeGreaterThan(-1);
    expect(html).not.toContain("Neufabrik (aktiv)");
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
