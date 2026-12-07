import { describe, expect, it, vi } from "vitest";
import {
  applyTheme,
  getSystemTheme,
  readStoredTheme,
  resolveTheme,
  THEME_STORAGE_KEY,
  writeStoredTheme,
} from "./theme";

describe("Theme-Logik", () => {
  it("liest nur gültige gespeicherte Modi aus dem Speicher", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    };

    expect(readStoredTheme(storage)).toBeNull();

    store.set(THEME_STORAGE_KEY, "light");
    expect(readStoredTheme(storage)).toBe("light");

    store.set(THEME_STORAGE_KEY, "dark");
    expect(readStoredTheme(storage)).toBe("dark");

    store.set(THEME_STORAGE_KEY, "ungueltig");
    expect(readStoredTheme(storage)).toBeNull();
  });

  it("fängt Speicherfehler beim Lesen und Schreiben sauber ab", () => {
    const broken = {
      getItem: () => {
        throw new Error("Speicher gesperrt");
      },
      setItem: () => {
        throw new Error("Speicher gesperrt");
      },
    };

    expect(readStoredTheme(broken)).toBeNull();
    expect(() => writeStoredTheme("light", broken)).not.toThrow();
  });

  it("schreibt die Auswahl unter dem Schlüssel ibso.theme", () => {
    const setItem = vi.fn();
    writeStoredTheme("light", { setItem });
    expect(setItem).toHaveBeenCalledWith(THEME_STORAGE_KEY, "light");
  });

  it("folgt dem Systemmodus und bevorzugt eine gespeicherte Wahl", () => {
    expect(getSystemTheme(() => ({ matches: true }))).toBe("light");
    expect(getSystemTheme(() => ({ matches: false }))).toBe("dark");

    expect(resolveTheme(null, "light")).toBe("light");
    expect(resolveTheme(null, "dark")).toBe("dark");
    expect(resolveTheme("dark", "light")).toBe("dark");
    expect(resolveTheme("light", "dark")).toBe("light");
  });

  it("setzt data-theme auf dem Wurzelelement", () => {
    const setAttribute = vi.fn();
    applyTheme("light", { setAttribute } as unknown as HTMLElement);
    expect(setAttribute).toHaveBeenCalledWith("data-theme", "light");
  });
});
