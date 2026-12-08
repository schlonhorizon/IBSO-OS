// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../ui";
import { ThemeProvider } from "../theme";
import { AccountMenu } from "./account-menu";
import { LoginScreen } from "./screens";

// Nur in Tests existierender Skin.
const testSkin = "pruefstand";

const apiMock = vi.hoisted(() => ({
  fetchLoginProfiles: vi.fn(),
  fetchOwnSkins: vi.fn(),
  selectOwnSkin: vi.fn(),
}));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  ...apiMock,
}));

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  window.matchMedia ??= (() => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

async function render(node: React.ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <QueryClientProvider client={new QueryClient()}>
          <ThemeProvider>
            <ToastProvider>{node}</ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    );
  });
}

describe("Skin am Login", () => {
  it("setzt data-skin auf Rahmen und PIN-Pad und wechselt mit dem Profil", async () => {
    apiMock.fetchLoginProfiles.mockResolvedValue([
      { slug: "tom", name: "Tom", photo: "/t.jpg", skin: "standard" },
      { slug: "grill", name: "Grill", photo: "/g.jpg", skin: testSkin },
    ]);
    await render(<LoginScreen onLogin={() => {}} />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const frame = container.querySelector("main");
    const pad = () => container.querySelector("div[data-skin]");
    expect(frame?.getAttribute("data-skin")).toBe("standard");
    expect(pad()?.getAttribute("data-skin")).toBe("standard");

    const grill = [...container.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Grill"),
    );
    await act(async () => grill?.click());
    expect(frame?.getAttribute("data-skin")).toBe(testSkin);
    expect(pad()?.getAttribute("data-skin")).toBe(testSkin);
  });
});

describe("Skin im Profilmenü", () => {
  const profile = {
    id: 1,
    slug: "tom",
    name: "Tom",
    photo: "/t.jpg",
    isAdmin: false,
    pinMustChange: false,
  };

  async function openSkins() {
    await render(
      <AccountMenu
        profile={profile}
        onLogout={async () => {}}
        onSwitch={async () => {}}
        onPinChanged={() => {}}
        onSessionRevoked={async () => {}}
      />,
    );
    await act(async () =>
      container.querySelector<HTMLButtonElement>("button")?.click(),
    );
    const open = [...document.body.querySelectorAll("button")].find((b) =>
      b.textContent?.includes("Anmelde-Skin"),
    );
    await act(async () => open?.click());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }

  it("zeigt ohne weitere Skins nur „Standard“", async () => {
    apiMock.fetchOwnSkins.mockResolvedValue({
      selected: "standard",
      unlocked: ["standard"],
    });
    await openSkins();
    const options = document.body.querySelectorAll("[aria-pressed]");
    expect(options).toHaveLength(1);
    expect(options[0]?.textContent).toContain("Standard");
    expect(options[0]?.getAttribute("aria-pressed")).toBe("true");
  });

  it("wählt einen freigeschalteten Skin", async () => {
    apiMock.fetchOwnSkins.mockResolvedValue({
      selected: "standard",
      unlocked: ["standard", testSkin],
    });
    apiMock.selectOwnSkin.mockResolvedValue({
      selected: testSkin,
      unlocked: ["standard", testSkin],
    });
    await openSkins();
    const options = [
      ...document.body.querySelectorAll<HTMLElement>("[aria-pressed]"),
    ];
    expect(options).toHaveLength(2);
    expect(
      options[1]?.querySelector(`[data-skin="${testSkin}"]`),
    ).not.toBeNull();
    await act(async () => options[1]?.click());
    expect(apiMock.selectOwnSkin).toHaveBeenCalledWith(testSkin);
    expect(
      document.body
        .querySelectorAll("[aria-pressed]")[1]
        ?.getAttribute("aria-pressed"),
    ).toBe("true");
  });
});
