// @vitest-environment jsdom
import type { FeedThread } from "@ibso/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  fetchFeedPosts: vi.fn(),
  createFeedPost: vi.fn(),
  fetchUnread: vi.fn(),
}));

vi.mock("./api", async () => {
  const { useMutation, useQuery, useQueryClient } = await import(
    "@tanstack/react-query"
  );
  return {
    feedKeys: { all: ["feed"], posts: ["feed", "posts"] },
    feedUnreadKey: ["feed", "unread"],
    useFeedPostsQuery: () =>
      useQuery({ queryKey: ["feed", "posts"], queryFn: api.fetchFeedPosts }),
    useFeedUnreadQuery: () =>
      useQuery({ queryKey: ["feed", "unread"], queryFn: api.fetchUnread }),
    useCreateFeedPostMutation: () => {
      const client = useQueryClient();
      return useMutation({
        mutationFn: (input: { body: string }) => api.createFeedPost(input),
        onSuccess: () => client.invalidateQueries({ queryKey: ["feed"] }),
      });
    },
  };
});

import { ToastProvider } from "../../ui";
import { FeedHubWidget, FeedTileMetric, latestPosts } from "./hub-widget";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function thread(id: number, body = `Beitrag ${id}`): FeedThread {
  return {
    id,
    parentId: null,
    body,
    createdAt: `2026-12-0${Math.min(id, 9)}T10:00:00.000Z`,
    editedAt: null,
    author: {
      id: 1,
      slug: "grill",
      name: "Grill",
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

let host: HTMLDivElement;
let unmount: () => void;
let unreadCount: number;
let stored: FeedThread[];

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
        <MemoryRouter>
          <ToastProvider>{ui}</ToastProvider>
        </MemoryRouter>
      </QueryClientProvider>,
    ),
  );
  unmount = () => act(() => root.unmount());
  await settle();
}

function setTextarea(value: string) {
  const area = host.querySelector("textarea") as HTMLTextAreaElement;
  const setter = Object.getOwnPropertyDescriptor(
    HTMLTextAreaElement.prototype,
    "value",
  )?.set;
  act(() => {
    setter?.call(area, value);
    area.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  unreadCount = 3;
  stored = [1, 2, 3, 4, 5, 6, 7].map((id) => thread(id));
  api.fetchFeedPosts.mockImplementation(async () => ({
    threads: stored,
    profiles: [],
  }));
  api.fetchUnread.mockImplementation(async () => ({ count: unreadCount }));
  api.createFeedPost.mockImplementation(async (input: { body: string }) => {
    const created = thread(8, input.body);
    stored = [...stored, created];
    unreadCount += 1;
    return created;
  });
});
afterEach(() => {
  unmount();
  host.remove();
});

describe("Hub-Widget Feed", () => {
  it("zeigt die letzten fünf Beiträge, neueste zuerst, mit Autor und Zeit", async () => {
    await show(<FeedHubWidget />);
    const items = [...host.querySelectorAll("[data-feed-hub-post]")];
    expect(items).toHaveLength(5);
    expect(items[0]?.textContent).toContain("Beitrag 7");
    expect(items[4]?.textContent).toContain("Beitrag 3");
    expect(items[0]?.textContent).toContain("Grill");
    expect(items[0]?.querySelector("time")?.getAttribute("datetime")).toBe(
      "2026-12-07T10:00:00.000Z",
    );
    expect(host.textContent).toContain("3 ungelesene Beiträge");
    expect(
      [...host.querySelectorAll("a")].some(
        (a) => a.getAttribute("href") === "/feed",
      ),
    ).toBe(true);
  });

  it("latestPosts begrenzt und sortiert", () => {
    const list = latestPosts([thread(1), thread(3), thread(2)], 2);
    expect(list.map((t) => t.id)).toEqual([3, 2]);
  });

  it("zeigt Leerzustand und Fehler", async () => {
    stored = [];
    await show(<FeedHubWidget />);
    expect(host.textContent).toContain("Noch keine Beiträge");
    unmount();
    host.remove();
    api.fetchFeedPosts.mockRejectedValue(new Error("Feed kaputt"));
    await show(<FeedHubWidget />);
    expect(host.textContent).toContain("Feed kaputt");
  });

  it("Posten aktualisiert Liste und Zähler", async () => {
    await show(<FeedHubWidget />);
    setTextarea("Hallo vom Hub");
    const submit = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Posten"),
    );
    act(() => submit?.click());
    await settle();
    expect(api.createFeedPost).toHaveBeenCalledWith({
      body: "Hallo vom Hub",
      parentId: null,
    });
    const first = host.querySelector("[data-feed-hub-post]");
    expect(first?.textContent).toContain("Hallo vom Hub");
    expect(host.textContent).toContain("4 ungelesene Beiträge");
  });

  it("Zeichenlimit greift: 141 Zeichen werden nicht gesendet", async () => {
    await show(<FeedHubWidget />);
    setTextarea("x".repeat(141));
    expect(host.textContent).toContain("141 / 140 Zeichen");
    expect(host.textContent).toContain("höchstens 140 Zeichen");
    const submit = [...host.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Posten"),
    );
    act(() => submit?.click());
    await settle();
    expect(api.createFeedPost).not.toHaveBeenCalled();
  });

  it("Kachel-Kennzahl nennt die ungelesenen Beiträge", async () => {
    await show(<FeedTileMetric />);
    expect(host.textContent).toBe("3 ungelesene Beiträge");
    unmount();
    host.remove();
    unreadCount = 1;
    await show(<FeedTileMetric />);
    expect(host.textContent).toBe("1 ungelesener Beitrag");
  });
});
