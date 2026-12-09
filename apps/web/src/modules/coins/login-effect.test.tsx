// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProfileTabsProvider } from "../../core/profile-tabs";
import { LoginEffectEnabledField } from "./account";
import { CoinsProvider } from "./runtime";

HTMLCanvasElement.prototype.getContext = () => null;

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

async function mount(claim: { effectId: string; mode: string } | null) {
  const calls: { method: string; path: string; body: string | null }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = input instanceof Request ? input : null;
      const url = request?.url ?? String(input);
      const path = new URL(url, "http://localhost").pathname;
      const method = request?.method ?? init?.method ?? "GET";
      const body = request ? await request.text() : String(init?.body ?? "");
      calls.push({ method, path, body: body || null });
      if (path === "/api/coins/login-effect/claim") {
        return Response.json(claim ?? { effectId: null, mode: null });
      }
      if (path === "/api/coins/login-effect/enabled") {
        return Response.json({ enabled: JSON.parse(body).enabled });
      }
      if (path === "/api/coins/notices") {
        return Response.json({ items: [], total: 0 });
      }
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
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  return calls;
}

const dialog = () => document.querySelector('[role="dialog"]');
const notice = () => document.querySelector(".coin-effect-notice");
const hideBox = () =>
  document.querySelector<HTMLInputElement>(
    '.coin-effect-notice input[type="checkbox"], [role="dialog"] input[type="checkbox"]',
  );

describe("Login-Effekt beim Anmelden", () => {
  it("zeigt einen dauerhaften Effekt ohne blockierendes Popup und schließt per Escape", async () => {
    await mount({ effectId: "snowfall", mode: "permanent" });
    expect(dialog()).toBeNull();
    expect(document.querySelector('[aria-modal="true"]')).toBeNull();
    expect(notice()?.getAttribute("role")).toBe("status");
    expect(notice()?.textContent).toContain("Schneefall gemeldet!");
    expect(notice()?.textContent).not.toContain("Weiter zum Dienst");
    // Fokus wird nicht gestohlen.
    expect(notice()?.contains(document.activeElement)).toBe(false);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(notice()).toBeNull();
  });

  it("schließt den Hinweis per Klick auf „Hinweis schließen“", async () => {
    await mount({ effectId: "snowfall", mode: "permanent" });
    const close = document.querySelector<HTMLButtonElement>(
      'button[aria-label="Hinweis schließen"]',
    );
    expect(close).not.toBeNull();
    await act(async () => {
      close?.click();
    });
    expect(notice()).toBeNull();
  });

  it("speichert „Nicht mehr anzeigen“ im Hinweis über die Schalter-Route", async () => {
    const calls = await mount({ effectId: "snowfall", mode: "permanent" });
    await act(async () => {
      hideBox()?.click();
    });
    const save = calls.find(
      (call) => call.path === "/api/coins/login-effect/enabled",
    );
    expect(save?.method).toBe("PUT");
    expect(JSON.parse(save?.body ?? "{}")).toEqual({ enabled: false });
    expect(hideBox()?.checked).toBe(true);
  });

  it("zeigt einen einmaligen Effekt wie bisher als Popup mit „Nicht mehr anzeigen“", async () => {
    const calls = await mount({ effectId: "confetti", mode: "once" });
    expect(dialog()?.getAttribute("aria-modal")).toBe("true");
    expect(dialog()?.getAttribute("aria-label")).toBe("Konfettifreigabe");
    expect(notice()).toBeNull();
    const button = [...document.querySelectorAll("button")].find(
      (b) => b.textContent === "Weiter zum Dienst",
    );
    expect(button).toBeDefined();
    await act(async () => {
      hideBox()?.click();
    });
    expect(
      calls.some(
        (call) =>
          call.path === "/api/coins/login-effect/enabled" &&
          call.body === JSON.stringify({ enabled: false }),
      ),
    ).toBe(true);
    await act(async () => {
      button?.click();
    });
    expect(dialog()).toBeNull();
  });

  it("zeigt nichts, wenn der Server keinen Effekt liefert", async () => {
    await mount(null);
    expect(dialog()).toBeNull();
    expect(notice()).toBeNull();
  });

  it("schaltet den Login-Effekt im Konto wieder an und aus", async () => {
    const calls = await mount(null);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <QueryClientProvider client={new QueryClient()}>
          <LoginEffectEnabledField enabled={false} />
        </QueryClientProvider>,
      );
    });
    const toggle = container.querySelector<HTMLInputElement>(
      'input[type="checkbox"]',
    );
    expect(toggle?.checked).toBe(false);
    expect(toggle?.closest("label")?.textContent).toContain(
      "Login-Effekt beim Anmelden zeigen",
    );
    await act(async () => {
      toggle?.click();
    });
    const save = calls.find(
      (call) => call.path === "/api/coins/login-effect/enabled",
    );
    expect(save?.method).toBe("PUT");
    expect(JSON.parse(save?.body ?? "{}")).toEqual({ enabled: true });
  });
});
