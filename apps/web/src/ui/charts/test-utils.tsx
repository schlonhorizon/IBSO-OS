import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { vi } from "vitest";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

/** Rendert in ein echtes DOM (jsdom) und räumt am Ende auf. */
export function mount(element: ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(element));
  return {
    host,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

export function fire(target: Element, type: string) {
  act(() => {
    target.dispatchEvent(new MouseEvent(type, { bubbles: true }));
  });
}
export const hover = (el: Element) => fire(el, "pointerover");
export const unhover = (el: Element) => fire(el, "pointerout");
export const focusIn = (el: Element) => fire(el, "focusin");
export const click = (el: Element) => fire(el, "click");
export const focusOut = (el: Element) => fire(el, "focusout");

export /** Ersatz für ResizeObserver, damit Tests eine Breite vorgeben können. */
function stubResizeObserver() {
  const callbacks: Array<(width: number) => void> = [];
  class FakeObserver {
    private readonly callback: ResizeObserverCallback;
    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      callbacks.push((width) =>
        this.callback(
          [{ contentRect: { width } } as ResizeObserverEntry],
          this as unknown as ResizeObserver,
        ),
      );
    }
    observe() {}
    disconnect() {}
    unobserve() {}
  }
  vi.stubGlobal("ResizeObserver", FakeObserver);
  return (width: number) =>
    act(() => {
      for (const cb of callbacks) cb(width);
    });
}
