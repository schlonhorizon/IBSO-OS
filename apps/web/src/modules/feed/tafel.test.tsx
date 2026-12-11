// @vitest-environment jsdom
import type { FeedThread } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({ fetchFeedPosts: vi.fn() }));

vi.mock("./api", async () => {
  const { useQuery } = await import("@tanstack/react-query");
  return {
    useFeedPostsQuery: () =>
      useQuery({ queryKey: ["feed", "posts"], queryFn: api.fetchFeedPosts }),
  };
});

import {
  TafelSlotProvider,
  useTafelContributions,
} from "../../core/tafel-slot";
import {
  buildFeedTafel,
  FEED_TAFEL_BODY_MAX,
  FeedTafelProvider,
} from "./tafel";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function thread(id: number, body: string, name = "Grill"): FeedThread {
  return {
    id,
    parentId: null,
    body,
    createdAt: `2026-12-0${Math.min(id, 9)}T10:00:00.000Z`,
    editedAt: null,
    author: {
      id: 1,
      slug: "grill",
      name,
      photo: "/team/grill.jpg",
      isAdmin: false,
      isFun: false,
    },
    replyToAuthor: null,
    mentions: [],
    reactions: [],
    replies: [],
  };
}

function textOf(tafel: ReturnType<typeof buildFeedTafel>): string {
  return tafel && tafel.kind === "info" ? (tafel.text ?? "") : "";
}

describe("buildFeedTafel", () => {
  it("nimmt den letzten Beitrag mit Autor, Titel und Link auf den Feed", () => {
    const tafel = buildFeedTafel([thread(1, "alt"), thread(3, "neu")]);
    expect(tafel).toMatchObject({
      kind: "info",
      sourceId: "feed",
      format: "s",
      title: "Mitgehört:",
      href: "/feed",
    });
    expect(textOf(tafel)).toBe("Grill: neu");
  });

  it("meldet ohne Beiträge keine Tafel (auch bei nur automatischen Meldungen)", () => {
    // Automatische Meldungen liefert die Beitrags-API nicht: die Liste bleibt leer.
    expect(buildFeedTafel([])).toBeNull();
    expect(buildFeedTafel([thread(1, "   ")])).toBeNull();
  });

  it("lässt Texte bis 140 Zeichen unverändert und kürzt längere", () => {
    const exact = "a".repeat(FEED_TAFEL_BODY_MAX);
    expect(textOf(buildFeedTafel([thread(1, exact)]))).toBe(`Grill: ${exact}`);
    const longer = textOf(buildFeedTafel([thread(1, "b".repeat(200))]));
    expect(longer).toBe(`Grill: ${"b".repeat(FEED_TAFEL_BODY_MAX - 1)}…`);
    const longName = buildFeedTafel([
      thread(1, "c".repeat(200), "N".repeat(50)),
    ]);
    expect(textOf(longName).length).toBeLessThanOrEqual(160);
    expect(textOf(longName)).toContain("c".repeat(FEED_TAFEL_BODY_MAX - 1));
  });

  it("behält HTML und lange Wörter als reinen Text", () => {
    const word = "x".repeat(120);
    const text = textOf(
      buildFeedTafel([thread(1, `<img src=x onerror=alert(1)> ${word}`)]),
    );
    expect(text).toContain("<img src=x onerror=alert(1)>");
    expect(text).toContain("x".repeat(100));
  });
});

function Probe() {
  const entries = useTafelContributions();
  return (
    <ul>
      {entries.map((entry) => (
        <li key={entry.id} data-testid="eintrag">
          {entry.kind === "info" ? `${entry.title} ${entry.text}` : entry.id}
        </li>
      ))}
    </ul>
  );
}

describe("FeedTafelProvider", () => {
  let host: HTMLDivElement;
  let unmount: () => void;
  let client: QueryClient;

  async function settle() {
    for (let i = 0; i < 6; i++)
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 0));
      });
  }

  function mount() {
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    act(() => {
      root.render(
        <QueryClientProvider client={client}>
          <TafelSlotProvider>
            <FeedTafelProvider>
              <Probe />
            </FeedTafelProvider>
          </TafelSlotProvider>
        </QueryClientProvider>,
      );
    });
    unmount = () => act(() => root.unmount());
  }

  beforeEach(() => {
    api.fetchFeedPosts.mockReset();
    unmount = () => {};
  });

  afterEach(() => {
    unmount();
    host.remove();
  });

  it("zeigt den letzten Beitrag als Text und entfernt ihn nach dem Löschen", async () => {
    api.fetchFeedPosts.mockResolvedValue({
      threads: [thread(1, "Erster"), thread(2, "<b>Zweiter</b>")],
      profiles: [],
    });
    mount();
    await settle();
    const items = host.querySelectorAll("[data-testid=eintrag]");
    expect(items).toHaveLength(1);
    expect(items[0]?.textContent).toBe("Mitgehört: Grill: <b>Zweiter</b>");
    expect(host.querySelector("b")).toBeNull();

    // Beitrag 2 gelöscht: Tafel zeigt den vorherigen Beitrag.
    api.fetchFeedPosts.mockResolvedValue({
      threads: [thread(1, "Erster")],
      profiles: [],
    });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["feed"] });
    });
    await settle();
    expect(host.querySelector("[data-testid=eintrag]")?.textContent).toBe(
      "Mitgehört: Grill: Erster",
    );

    // Letzter Beitrag gelöscht: keine Tafel mehr.
    api.fetchFeedPosts.mockResolvedValue({ threads: [], profiles: [] });
    await act(async () => {
      await client.invalidateQueries({ queryKey: ["feed"] });
    });
    await settle();
    expect(host.querySelectorAll("[data-testid=eintrag]")).toHaveLength(0);
  });
});
