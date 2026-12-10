// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as api from "../api";
import { gameResetEvent } from "../game-reset";
import { ResetForm } from "./reset-form";

function setInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  );
  descriptor?.set?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

describe("ResetForm", () => {
  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("zeigt den Komplett-Reset-Knopf, prüft das Sicherheitswort und meldet den Reset", async () => {
    const resetSpy = vi
      .spyOn(api, "resetGame")
      .mockResolvedValue({ backupPath: "/data/backups/ibso-test.db" });
    const queryClient = new QueryClient();
    const invalidateSpy = vi
      .spyOn(queryClient, "invalidateQueries")
      .mockResolvedValue();
    const receivedAreas: string[] = [];
    const onReset = (event: WindowEventMap[typeof gameResetEvent]) => {
      receivedAreas.push(event.detail.area);
    };
    window.addEventListener(gameResetEvent, onReset);

    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <ResetForm />
          </QueryClientProvider>,
        );
      });

      const buttons = Array.from(container.querySelectorAll("button"));
      expect(buttons.map((b) => b.textContent)).toEqual([
        "Coins und Shop",
        "Feed",
        "Normen",
        "Werksregister",
        "Alles zurücksetzen",
      ]);

      const allButton = buttons.find(
        (b) => b.textContent === "Alles zurücksetzen",
      );
      act(() => {
        allButton?.click();
      });

      const input = container.querySelector<HTMLInputElement>("#reset-word");
      const submit = container.querySelector<HTMLButtonElement>(
        'button[type="submit"]',
      );
      expect(input).not.toBeNull();
      expect(submit?.disabled).toBe(true);

      act(() => {
        if (input) setInputValue(input, "NORMEN LÖSCHEN");
      });
      expect(submit?.disabled).toBe(true);

      act(() => {
        if (input) setInputValue(input, "ZURÜCKSETZEN");
      });
      expect(submit?.disabled).toBe(false);

      await act(async () => {
        submit?.click();
      });

      expect(resetSpy).toHaveBeenCalledWith("all", "ZURÜCKSETZEN");
      expect(invalidateSpy).toHaveBeenCalledTimes(1);
      expect(receivedAreas).toEqual(["all"]);
      expect(container.querySelector("output")?.textContent).toContain(
        "/data/backups/ibso-test.db",
      );
    } finally {
      window.removeEventListener(gameResetEvent, onReset);
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("setzt das Werksregister mit dem üblichen Bestätigungswort zurück", async () => {
    const resetSpy = vi
      .spyOn(api, "resetGame")
      .mockResolvedValue({ backupPath: "/data/backups/ibso-werke.db" });
    const queryClient = new QueryClient();
    vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    try {
      act(() => {
        root.render(
          <QueryClientProvider client={queryClient}>
            <ResetForm />
          </QueryClientProvider>,
        );
      });
      const button = Array.from(container.querySelectorAll("button")).find(
        (b) => b.textContent === "Werksregister",
      );
      act(() => {
        button?.click();
      });
      expect(container.textContent).toContain(
        "Löscht alle Werke samt Rezepten, Lieferungen und Titelbildern.",
      );
      const input = container.querySelector<HTMLInputElement>("#reset-word");
      act(() => {
        if (input) setInputValue(input, "ZURÜCKSETZEN");
      });
      await act(async () => {
        container
          .querySelector<HTMLButtonElement>('button[type="submit"]')
          ?.click();
      });
      expect(resetSpy).toHaveBeenCalledWith("werke", "ZURÜCKSETZEN");
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });
});
