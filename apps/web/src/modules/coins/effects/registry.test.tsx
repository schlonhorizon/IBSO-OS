// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOGIN_EFFECT_ID,
  effectList,
  effectRegistry,
  getLoginEffect,
  type LoginEffectId,
} from "./index";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

function createMockContext2D() {
  return {
    globalAlpha: 1,
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineCap: "butt",
    clearRect: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    setTransform: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    fillRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
  } as unknown as CanvasRenderingContext2D;
}

describe("effectRegistry & Login-Effekt-Presets", () => {
  let container: HTMLDivElement;
  let root: Root;
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let cancelSpy: ReturnType<typeof vi.fn>;
  let reducedMotion: boolean;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      createMockContext2D(),
    );

    rafCallbacks = new Map();
    nextRafId = 1;
    vi.stubGlobal(
      "requestAnimationFrame",
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.set(id, cb);
        return id;
      }),
    );
    cancelSpy = vi.fn((id: number) => {
      rafCallbacks.delete(id);
    });
    vi.stubGlobal("cancelAnimationFrame", cancelSpy);

    reducedMotion = false;
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query.includes("prefers-reduced-motion") && reducedMotion,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("liefert für jede registrierte Effekt-ID Metadaten und eine Komponente", () => {
    const expectedIds: LoginEffectId[] = [
      "confetti",
      "christmas-confetti",
      "snowfall",
      "fireworks",
      "fairy-lights",
      "rudolf-melts",
    ];

    expect(effectList.map((item) => item.id)).toEqual(expectedIds);

    for (const id of expectedIds) {
      const entry = effectRegistry[id];
      expect(entry).toBeDefined();
      expect(entry.id).toBe(id);
      expect(entry.name.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(typeof entry.Component).toBe("function");
      expect(getLoginEffect(id)).toBe(entry);
    }
  });

  it("fällt bei unbekannter oder leerer Effekt-ID auf Konfetti zurück", () => {
    const fallback = effectRegistry[DEFAULT_LOGIN_EFFECT_ID];
    expect(fallback.id).toBe("confetti");
    expect(getLoginEffect("unbekannt-42")).toBe(fallback);
    expect(getLoginEffect("")).toBe(fallback);
    expect(getLoginEffect(null)).toBe(fallback);
    expect(getLoginEffect(undefined)).toBe(fallback);
  });

  it("rendert jedes Preset fehlerfrei auf Canvas und räumt beim Unmount auf", () => {
    for (const effect of effectList) {
      const EffectComponent = effect.Component;
      const localContainer = document.createElement("div");
      document.body.append(localContainer);
      const localRoot = createRoot(localContainer);

      reducedMotion = false;
      act(() => localRoot.render(<EffectComponent durationMs={5000} />));
      expect(localContainer.querySelector("canvas")).not.toBeNull();

      // Einen Animations-Frame ausführen
      act(() => {
        const entries = [...rafCallbacks.entries()];
        rafCallbacks.clear();
        for (const [, cb] of entries) cb(200);
      });

      act(() => localRoot.unmount());
      expect(cancelSpy).toHaveBeenCalled();

      // Auch im Reduced-Motion-Modus fehlerfrei rendern
      reducedMotion = true;
      const reducedRoot = createRoot(localContainer);
      act(() => reducedRoot.render(<EffectComponent durationMs={5000} />));
      expect(localContainer.querySelector("canvas")).not.toBeNull();
      act(() => reducedRoot.unmount());

      localContainer.remove();
    }
  });
});
