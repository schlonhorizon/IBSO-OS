// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MainframeStatus } from "./mainframe-status";

function dispatchMousePointer(
  target: Element,
  type: "pointerover" | "pointerout",
  relatedTarget: EventTarget | null = null,
) {
  const EventCtor =
    typeof PointerEvent !== "undefined" ? PointerEvent : MouseEvent;
  const event = new EventCtor(type, {
    bubbles: true,
    cancelable: true,
    relatedTarget,
  });
  if (!("pointerType" in event) || event.pointerType !== "mouse") {
    Object.defineProperty(event, "pointerType", {
      value: "mouse",
      configurable: true,
    });
  }
  target.dispatchEvent(event);
}

describe("MainframeStatus Popover", () => {
  const originalResizeObserver = globalThis.ResizeObserver;

  beforeEach(() => {
    vi.useFakeTimers();
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    document.documentElement.style.setProperty("--space-1", "8px");
    document.documentElement.style.setProperty("--space-2", "16px");
    if (typeof globalThis.ResizeObserver === "undefined") {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
  });

  afterEach(() => {
    vi.useRealTimers();
    document.documentElement.style.removeProperty("--space-1");
    document.documentElement.style.removeProperty("--space-2");
    globalThis.ResizeObserver = originalResizeObserver;
    document.body.innerHTML = "";
  });

  it.each([
    [9_999, "9999 ms"],
    [10_000, "≥10 s"],
    [123_456_789, "≥10 s"],
  ])(
    "begrenzt die Statusanzeige für %i ms auf die Breite des Sizers",
    (latencyMs, visibleLatency) => {
      const container = document.createElement("div");
      document.body.appendChild(container);
      const root = createRoot(container);

      try {
        act(() => {
          root.render(
            <MainframeStatus
              overrideState={{ status: "connected", latencyMs }}
            />,
          );
        });

        const fullStatus = `MAINFRAME IBSO-01 · VERBUNDEN · ${latencyMs} ms`;
        const output = container.querySelector("output");
        const visibleStatus =
          output?.querySelector('[aria-hidden="true"]')?.textContent ??
          output?.textContent;
        expect(visibleStatus).toBe(
          `MAINFRAME IBSO-01 · VERBUNDEN · ${visibleLatency}`,
        );
        expect(visibleStatus?.length).toBeLessThanOrEqual(
          output?.parentElement?.dataset.sizer?.length ?? 0,
        );
        expect(
          output?.querySelector(".sr-only")?.textContent ?? output?.textContent,
        ).toBe(fullStatus);

        const trigger = container.querySelector("button");
        expect(trigger?.getAttribute("aria-label")).toBe(fullStatus);
        act(() => {
          trigger?.click();
        });
        expect(
          document.body.querySelector('[aria-label="Mainframe-Status"]')
            ?.textContent,
        ).toBe(fullStatus);
      } finally {
        act(() => {
          root.unmount();
        });
        container.remove();
      }
    },
  );

  it("hält das Popover beim Hover-Übergang in den Inhalt offen und benennt den Dialog", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    try {
      act(() => {
        root.render(
          <MainframeStatus
            overrideState={{ status: "connected", latencyMs: 23 }}
          />,
        );
      });

      const trigger = container.querySelector("button");
      expect(trigger).not.toBeNull();
      expect(trigger?.getAttribute("aria-expanded")).toBe("false");

      // Hover auf die kompakte Schaltfläche öffnet das Popover.
      act(() => {
        dispatchMousePointer(trigger as Element, "pointerover");
      });

      const dialog = document.body.querySelector('[role="dialog"]');
      expect(dialog).not.toBeNull();
      expect(dialog?.getAttribute("aria-label")).toBe("Mainframe-Status");
      expect(dialog?.textContent).toContain(
        "MAINFRAME IBSO-01 · VERBUNDEN · 23 ms",
      );
      expect(trigger?.getAttribute("aria-expanded")).toBe("true");

      // Zeiger verlässt Schaltfläche in Richtung Spalt: Popover bleibt kurz offen.
      act(() => {
        dispatchMousePointer(trigger as Element, "pointerout", document.body);
        vi.advanceTimersByTime(100);
      });
      expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();

      // Zeiger erreicht den Popover-Inhalt vor Ablauf der Frist: Timer wird abgebrochen.
      act(() => {
        dispatchMousePointer(dialog as Element, "pointerover");
        vi.advanceTimersByTime(200);
      });
      expect(document.body.querySelector('[role="dialog"]')).not.toBeNull();

      // Zeiger verlässt den Popover-Inhalt: Nach Ablauf der Verzögerung schließt es.
      act(() => {
        dispatchMousePointer(dialog as Element, "pointerout", document.body);
        vi.advanceTimersByTime(150);
      });
      expect(document.body.querySelector('[role="dialog"]')).toBeNull();
      expect(trigger?.getAttribute("aria-expanded")).toBe("false");
    } finally {
      act(() => {
        root.unmount();
      });
      container.remove();
    }
  });

  it("räumt einen laufenden Hover-Timer beim Unmount sauber auf", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        <MainframeStatus overrideState={{ status: "disconnected" }} />,
      );
    });

    const trigger = container.querySelector("button") as Element;
    act(() => {
      dispatchMousePointer(trigger, "pointerover");
    });
    act(() => {
      dispatchMousePointer(trigger, "pointerout", document.body);
    });

    act(() => {
      root.unmount();
    });
    container.remove();

    expect(() => {
      vi.advanceTimersByTime(200);
    }).not.toThrow();
  });
});
