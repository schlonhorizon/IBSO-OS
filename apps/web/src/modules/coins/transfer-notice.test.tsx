// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileTabsProvider } from "../../core/profile-tabs";
import type { Notices } from "./api";
import { CoinsProvider } from "./runtime";
import { describeNotices } from "./transfer-notice";

const single: Notices = {
  items: [{ id: 5, senderName: "Tom", amount: 11, message: "geile sau" }],
  total: 11,
};
const several: Notices = {
  items: [
    { id: 5, senderName: "Tom", amount: 11, message: "geile sau" },
    { id: 6, senderName: "Grill", amount: 4, message: null },
    { id: 7, senderName: "Tom", amount: 10, message: null },
  ],
  total: 25,
};

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Überweisungsmeldung", () => {
  it("beschreibt einzelne und mehrere Überweisungen", () => {
    expect(describeNotices(single)).toBe(
      "Tom hat dir 11 Coins geschickt: geile sau",
    );
    expect(describeNotices(several)).toBe(
      "3 neue Überweisungen, zusammen 25 Coins",
    );
    expect(
      describeNotices({
        items: [{ id: 1, senderName: "Tom", amount: 1, message: null }],
        total: 1,
      }),
    ).toBe("Tom hat dir 1 Coin geschickt");
  });

  async function mount(responses: Notices[]) {
    let current = responses[0] ?? { items: [], total: 0 };
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : String(input);
        const path = new URL(url, "http://localhost").pathname;
        const method = init?.method ?? "GET";
        calls.push(`${method} ${path}`);
        if (path === "/api/coins/notices/ack") {
          current = { items: [], total: 0 };
          return Response.json({ ok: true });
        }
        if (path === "/api/coins/notices") return Response.json(current);
        return Response.json({}, { status: 404 });
      }),
    );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider
            client={
              new QueryClient({ defaultOptions: { queries: { retry: false } } })
            }
          >
            <ProfileTabsProvider>
              <CoinsProvider>
                <p>Inhalt</p>
              </CoinsProvider>
            </ProfileTabsProvider>
          </QueryClientProvider>
        </MemoryRouter>,
      );
    });
    return {
      calls,
      setResponse: (next: Notices) => {
        current = next;
      },
    };
  }

  const status = () => document.querySelector('[role="status"]');
  const settle = async (done: () => boolean) => {
    for (let i = 0; i < 50 && !done(); i++) {
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 20));
      });
    }
  };

  it("zeigt beim Laden die Meldung und bestätigt sie mit „Gelesen“", async () => {
    const { calls } = await mount([single]);
    await settle(() => status() !== null);
    expect(status()?.textContent).toContain(
      "Tom hat dir 11 Coins geschickt: geile sau",
    );
    const button = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Gelesen",
    );
    await act(async () => {
      button?.click();
    });
    await settle(() => status() === null);
    expect(calls).toContain("POST /api/coins/notices/ack");
    expect(status()).toBeNull();
  });

  it("schließt per Escape, ohne zu bestätigen", async () => {
    const { calls } = await mount([single]);
    await settle(() => status() !== null);
    expect(status()).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(status()).toBeNull();
    expect(calls).not.toContain("POST /api/coins/notices/ack");
  });

  it("zeigt Eingänge bei offener Seite ohne Neuladen und aktualisiert das Guthaben", async () => {
    vi.useFakeTimers();
    const { calls, setResponse } = await mount([{ items: [], total: 0 }]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    expect(status()).toBeNull();
    const boardBefore = calls.filter(
      (c) => c === "GET /api/coins/board",
    ).length;
    setResponse(several);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(25_000);
    });
    expect(status()?.textContent).toContain(
      "3 neue Überweisungen, zusammen 25 Coins",
    );
    expect(
      calls.filter((c) => c === "GET /api/coins/board").length,
    ).toBeGreaterThan(boardBefore);
  });
});
