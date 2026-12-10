// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

import { feedUnreadKey } from "./api";
import { FeedHeaderControl } from "./unread-control";

afterEach(() => {
  vi.unstubAllGlobals();
});

function markup(count: number, path = "/") {
  const client = new QueryClient();
  client.setQueryData(feedUnreadKey, { count });
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={client}>
        <FeedHeaderControl />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

function badgeText(html: string): string | null {
  return /data-feed-unread=""[^>]*>([^<]*)</.exec(html)?.[1] ?? null;
}

describe("FeedHeaderControl", () => {
  it("zeigt bei 0 kein Abzeichen, 1–9 die Zahl, ab 10 „9+“", () => {
    expect(badgeText(markup(0))).toBeNull();
    expect(badgeText(markup(1))).toBe("1");
    expect(badgeText(markup(9))).toBe("9");
    expect(badgeText(markup(10))).toBe("9+");
    expect(badgeText(markup(12))).toBe("9+");
  });

  it("verlinkt auf den Feed und nennt die Anzahl im Namen", () => {
    const html = markup(3);
    expect(html).toContain('href="/feed"');
    expect(html).toContain('aria-label="Feed, 3 ungelesene Beiträge"');
    expect(markup(1)).toContain('aria-label="Feed, 1 ungelesene Beitrag"');
    expect(markup(0)).toContain('aria-label="Feed"');
  });

  it("setzt den Lesestand, sobald der Feed offen ist", async () => {
    const fetchMock = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input instanceof Request ? input.url : input);
        const method =
          init?.method ?? (input instanceof Request ? input.method : "GET");
        if (url.endsWith("/api/feed/read") && method === "POST") {
          return Response.json({ count: 0 });
        }
        return Response.json({ count: 4 });
      },
    );
    vi.stubGlobal("fetch", fetchMock);
    const client = new QueryClient();
    client.setQueryData(feedUnreadKey, { count: 4 });
    const container = document.createElement("div");
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={["/feed"]}>
          <QueryClientProvider client={client}>
            <FeedHeaderControl />
          </QueryClientProvider>
        </MemoryRouter>,
      );
    });
    await vi.waitFor(() => {
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input instanceof Request ? input.url : input).endsWith(
            "/api/feed/read",
          ),
        ),
      ).toBe(true);
    });
    await vi.waitFor(() => {
      expect(client.getQueryData(feedUnreadKey)).toEqual({ count: 0 });
    });
    await act(async () => root.unmount());
  });
});
