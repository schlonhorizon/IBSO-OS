// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ItemIcon } from "./item-icon";
import { filterItemsByName, ItemPicker } from "./item-picker";

const names: Record<string, string> = {
  eisen: "Eisenbarren",
  kupfer: "Kupferbarren",
  gummi: "Gummi",
  gruen: "Grüner Müll",
};
const getName = (id: string) => names[id] ?? id;
const getIconSrc = (id: string) => `/bilder/${id}.webp`;
const options = Object.keys(names);

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  (
    globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  ).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  document.body.innerHTML = "";
});

function render(props: Partial<Parameters<typeof ItemPicker>[0]> = {}) {
  const onChange = vi.fn();
  act(() => {
    root.render(
      <ItemPicker
        label="Ziel 1"
        value=""
        options={options}
        onChange={onChange}
        getName={getName}
        getIconSrc={getIconSrc}
        {...props}
      />,
    );
  });
  return onChange;
}

function trigger() {
  const button = container.querySelector("button");
  if (!button) throw new Error("Auswahl fehlt.");
  return button;
}

function open() {
  act(() => trigger().click());
  const dialog = document.body.querySelector('[role="dialog"]');
  if (!dialog) throw new Error("Dialog fehlt.");
  return dialog as HTMLElement;
}

function type(input: HTMLInputElement, text: string) {
  const setter = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set;
  act(() => {
    setter?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function rows(dialog: HTMLElement) {
  return [...dialog.querySelectorAll("li button")].map(
    (button) => button.getAttribute("aria-label") ?? "",
  );
}

describe("ItemPicker", () => {
  it("zeigt ohne Auswahl den Platzhalter und mit Auswahl Bild und Namen", () => {
    render();
    expect(trigger().textContent).toBe("Gegenstand wählen");
    render({ value: "eisen" });
    expect(trigger().textContent).toBe("Eisenbarren");
    const image = trigger().querySelector("img");
    expect(image?.getAttribute("src")).toBe("/bilder/eisen.webp");
    expect(image?.getAttribute("alt")).toBe("Symbol für Eisenbarren");
  });

  it("öffnet einen Dialog mit allen Optionen und Bildern", () => {
    render();
    const dialog = open();
    expect(dialog.textContent).toContain("Suche nach dem deutschen Namen.");
    expect(rows(dialog)).toEqual([
      "Eisenbarren",
      "Kupferbarren",
      "Gummi",
      "Grüner Müll",
    ]);
    expect(dialog.querySelectorAll("li img")).toHaveLength(4);
  });

  it("sucht nach dem deutschen Namen ohne Rücksicht auf Groß-/Kleinschreibung und Umlaute", () => {
    render();
    const dialog = open();
    const search = dialog.querySelector<HTMLInputElement>(
      'input[type="search"]',
    );
    if (!search) throw new Error("Suchfeld fehlt.");
    type(search, "BARREN");
    expect(rows(dialog)).toEqual(["Eisenbarren", "Kupferbarren"]);
    type(search, "gruner mull");
    expect(rows(dialog)).toEqual(["Grüner Müll"]);
    type(search, "gibt es nicht");
    expect(rows(dialog)).toEqual([]);
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe(
      "Keine passenden Gegenstände.",
    );
  });

  it("übergibt die gewählte ID und schließt den Dialog", () => {
    const onChange = render();
    const dialog = open();
    const row = [...dialog.querySelectorAll("li button")].find(
      (button) => button.getAttribute("aria-label") === "Kupferbarren",
    );
    act(() => (row as HTMLButtonElement).click());
    expect(onChange).toHaveBeenCalledWith("kupfer");
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("markiert die aktuelle Auswahl", () => {
    render({ value: "gummi" });
    const dialog = open();
    const current = dialog.querySelectorAll('[aria-current="true"]');
    expect(current).toHaveLength(1);
    expect(current[0]?.getAttribute("aria-label")).toBe("Gummi");
  });

  it("übernimmt Gruppen und Texte von außen", () => {
    render({
      groupOptions: (ids, search) =>
        search
          ? []
          : [
              ["Barren", ids.filter((id) => id.endsWith("n"))],
              ["Sonstiges", ids.filter((id) => !id.endsWith("n"))],
            ],
      texts: { title: "Werk wählen", empty: "Nichts da." },
    });
    const dialog = open();
    expect(dialog.textContent).toContain("Werk wählen");
    expect(dialog.querySelector('section[aria-label="Barren"]')).not.toBeNull();
    expect(
      dialog.querySelector('section[aria-label="Sonstiges"]'),
    ).not.toBeNull();
    const search = dialog.querySelector<HTMLInputElement>(
      'input[type="search"]',
    );
    if (!search) throw new Error("Suchfeld fehlt.");
    type(search, "x");
    expect(dialog.querySelector('[role="status"]')?.textContent).toBe(
      "Nichts da.",
    );
  });

  it("navigiert mit den Pfeiltasten von der Suche in die Liste", () => {
    render();
    const dialog = open();
    const search = dialog.querySelector<HTMLInputElement>(
      'input[type="search"]',
    );
    if (!search) throw new Error("Suchfeld fehlt.");
    act(() => {
      search.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }),
      );
    });
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Eisenbarren",
    );
    act(() => {
      document.activeElement?.dispatchEvent(
        new KeyboardEvent("keydown", { key: "End", bubbles: true }),
      );
    });
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Grüner Müll",
    );
  });
});

describe("filterItemsByName", () => {
  it("liefert eine Gruppe ohne Überschrift oder nichts", () => {
    expect(filterItemsByName(options, "kupfer", getName)).toEqual([
      ["", ["kupfer"]],
    ]);
    expect(filterItemsByName(options, "zzz", getName)).toEqual([]);
  });
});

describe("ItemIcon", () => {
  it("zeigt einen Platzhalter, wenn das Bild fehlt", () => {
    act(() => {
      root.render(<ItemIcon src="/fehlt.webp" name="Rohöl" />);
    });
    const image = container.querySelector("img");
    expect(image?.getAttribute("src")).toBe("/fehlt.webp");
    act(() => {
      image?.dispatchEvent(new Event("error"));
    });
    expect(container.querySelector("img")).toBeNull();
    expect(
      container.querySelector('[role="img"]')?.getAttribute("aria-label"),
    ).toBe("Kein Bild für Rohöl verfügbar");
  });
});
