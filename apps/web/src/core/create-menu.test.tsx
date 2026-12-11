// @vitest-environment jsdom
import { Boxes } from "lucide-react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { WebModule } from "../modules";
import { useCreateIntent } from "./create-intent";
import {
  buildCreateEntries,
  CreateMenu,
  keepFocusIfPlaced,
} from "./create-menu";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function mod(id: string, extra: Partial<WebModule> = {}): WebModule {
  return {
    id,
    title: id,
    icon: Boxes,
    routes: [{ path: `/${id}`, element: null }],
    ...extra,
  };
}

const modules: WebModule[] = [
  mod("feed", {
    create: [{ label: "Neuer Beitrag", to: "/feed?neu=1", order: 40 }],
  }),
  mod("ohne"),
  mod("normen", {
    create: [{ label: "Neue Norm", to: "/neu?neu=1", order: 10 }],
  }),
  mod("werke", {
    create: [{ label: "Neues Werk", to: "/werke?neu=1", order: 30 }],
  }),
  mod("planer", {
    create: [{ label: "Neuer Plan", to: "/planer?neu=1", order: 20 }],
  }),
];

describe("buildCreateEntries", () => {
  it("sammelt Einträge aller Module in fester Reihenfolge nach order", () => {
    expect(buildCreateEntries(modules).map((entry) => entry.label)).toEqual([
      "Neue Norm",
      "Neuer Plan",
      "Neues Werk",
      "Neuer Beitrag",
    ]);
  });

  it("liefert nichts, wenn kein Modul etwas anmeldet", () => {
    expect(buildCreateEntries([mod("a"), mod("b")])).toEqual([]);
  });
});

describe("CreateMenu", () => {
  let container: HTMLDivElement;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
  });

  afterEach(() => {
    container.remove();
    document.body.innerHTML = "";
  });

  function render(entries = buildCreateEntries(modules)) {
    const root = createRoot(container);
    act(() => {
      root.render(
        <MemoryRouter>
          <CreateMenu entries={entries} />
        </MemoryRouter>,
      );
    });
    return root;
  }

  it("zeigt ohne Einträge keinen Knopf", () => {
    render([]);
    expect(container.querySelector("button")).toBeNull();
  });

  it("öffnet per Tastatur und zeigt die vier Einträge in fester Reihenfolge", () => {
    render();
    const trigger = container.querySelector("button");
    expect(trigger?.textContent).toBe("+ Neu");
    act(() => {
      trigger?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      );
    });
    const items = Array.from(
      document.body.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]'),
    );
    expect(items.map((item) => item.textContent)).toEqual([
      "Neue Norm",
      "Neuer Plan",
      "Neues Werk",
      "Neuer Beitrag",
    ]);
    expect(items.map((item) => item.getAttribute("href"))).toEqual([
      "/neu?neu=1",
      "/planer?neu=1",
      "/werke?neu=1",
      "/feed?neu=1",
    ]);
  });
});

describe("keepFocusIfPlaced", () => {
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("lässt den Fokus, wenn die Zielseite ihn schon gesetzt hat", () => {
    const input = document.createElement("textarea");
    document.body.append(input);
    input.focus();
    const event = new Event("focusScope.onUnmountAutoFocus", {
      cancelable: true,
    });
    keepFocusIfPlaced(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it("gibt den Fokus an „+ Neu“ zurück, wenn er sonst nirgends liegt", () => {
    const event = new Event("focusScope.onUnmountAutoFocus", {
      cancelable: true,
    });
    keepFocusIfPlaced(event);
    expect(event.defaultPrevented).toBe(false);
  });
});

function Probe({ onCreate }: { onCreate: () => void }) {
  useCreateIntent((next) => {
    next.delete("plan");
    onCreate();
  });
  const location = useLocation();
  return <p data-testid="search">{location.search}</p>;
}

describe("useCreateIntent", () => {
  async function renderAt(url: string, onCreate: () => void) {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={[url]}>
          <Probe onCreate={onCreate} />
        </MemoryRouter>,
      );
    });
    return container;
  }

  it("ruft den Handler einmal auf und entfernt neu=1 samt gewünschter Parameter", async () => {
    let calls = 0;
    const container = await renderAt("/x?neu=1&plan=3&q=a", () => {
      calls += 1;
    });
    expect(calls).toBe(1);
    expect(container.textContent).toBe("?q=a");
  });

  it("tut nichts ohne neu=1", async () => {
    let calls = 0;
    const container = await renderAt("/x?plan=3", () => {
      calls += 1;
    });
    expect(calls).toBe(0);
    expect(container.textContent).toBe("?plan=3");
  });
});
