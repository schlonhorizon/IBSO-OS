// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clampDpr,
  clampParticleCount,
  MAX_DPR,
  MAX_PARTICLES,
  ParticleCanvas,
  type ParticleScene,
  type ParticleSceneEnv,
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

describe("ParticleCanvas Engine", () => {
  let container: HTMLDivElement;
  let root: Root;
  let mockCtx: CanvasRenderingContext2D;
  let rafCallbacks: Map<number, FrameRequestCallback>;
  let nextRafId: number;
  let cancelAnimationFrameSpy: ReturnType<typeof vi.fn>;
  let requestAnimationFrameSpy: ReturnType<typeof vi.fn>;
  let reducedMotionMatches: boolean;

  beforeEach(() => {
    vi.useFakeTimers();
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);

    mockCtx = createMockContext2D();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
      mockCtx,
    );

    rafCallbacks = new Map();
    nextRafId = 1;
    requestAnimationFrameSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, cb);
      return id;
    });
    cancelAnimationFrameSpy = vi.fn((id: number) => {
      rafCallbacks.delete(id);
    });
    vi.stubGlobal("requestAnimationFrame", requestAnimationFrameSpy);
    vi.stubGlobal("cancelAnimationFrame", cancelAnimationFrameSpy);

    reducedMotionMatches = false;
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches:
          query.includes("prefers-reduced-motion") && reducedMotionMatches,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );

    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      value: 3,
    });
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 800,
    });
    Object.defineProperty(window, "innerHeight", {
      configurable: true,
      value: 600,
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function flushFrame(timestamp: number) {
    const entries = [...rafCallbacks.entries()];
    rafCallbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  }

  it("deckelt Partikelzahl und devicePixelRatio auf die Grenzwerte", () => {
    expect(clampParticleCount(500)).toBe(MAX_PARTICLES);
    expect(clampParticleCount(-10)).toBe(0);
    expect(clampParticleCount(45, 50)).toBe(45);
    expect(clampDpr(4)).toBe(MAX_DPR);
    expect(clampDpr(1.5)).toBe(1.5);
    expect(clampDpr(undefined)).toBe(1);

    const captured: { env: ParticleSceneEnv | null } = { env: null };
    const createScene = (): ParticleScene => ({
      init(env) {
        captured.env = env;
      },
      step: vi.fn(),
      draw: vi.fn(),
    });

    act(() =>
      root.render(
        <ParticleCanvas createScene={createScene} maxParticles={999} />,
      ),
    );

    const canvas = container.querySelector("canvas");
    expect(canvas).not.toBeNull();
    expect(canvas?.className).toContain("pointer-events-none");
    expect(canvas?.dataset.slot).toBe("particle-canvas");
    expect(captured.env).not.toBeNull();
    expect(captured.env?.dpr).toBe(MAX_DPR);
    expect(captured.env?.maxParticles).toBe(MAX_PARTICLES);
    expect(canvas?.width).toBe(800 * MAX_DPR);
    expect(canvas?.height).toBe(600 * MAX_DPR);
  });

  it("pausiert bei verstecktem Tab und räumt beim Unmount sauber auf", () => {
    let hidden = false;
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });

    const addDocSpy = vi.spyOn(document, "addEventListener");
    const removeDocSpy = vi.spyOn(document, "removeEventListener");
    const addWinSpy = vi.spyOn(window, "addEventListener");
    const removeWinSpy = vi.spyOn(window, "removeEventListener");

    const stepSpy = vi.fn();
    const drawSpy = vi.fn();
    const createScene = (): ParticleScene => ({
      init: vi.fn(),
      step: stepSpy,
      draw: drawSpy,
    });

    act(() =>
      root.render(
        <ParticleCanvas createScene={createScene} durationMs={5000} />,
      ),
    );

    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
    expect(addDocSpy).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function),
    );
    expect(addWinSpy).toHaveBeenCalledWith("resize", expect.any(Function));

    // Tab verstecken -> Animation stoppt
    hidden = true;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(cancelAnimationFrameSpy).toHaveBeenCalled();
    expect(rafCallbacks.size).toBe(0);

    // Tab wieder sichtbar -> Animation läuft weiter
    hidden = false;
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(rafCallbacks.size).toBe(1);

    // Unmount -> cancelAnimationFrame und Listener entfernen
    act(() => root.unmount());
    expect(cancelAnimationFrameSpy).toHaveBeenCalledTimes(2);
    expect(removeDocSpy).toHaveBeenCalledWith(
      "visibilitychange",
      expect.any(Function),
    );
    expect(removeWinSpy).toHaveBeenCalledWith("resize", expect.any(Function));
    expect(mockCtx.clearRect).toHaveBeenCalled();
  });

  it("endet nach durationMs automatisch und ruft onComplete einmalig auf", () => {
    const onComplete = vi.fn();
    const createScene = (): ParticleScene => ({
      init: vi.fn(),
      step: vi.fn(),
      draw: vi.fn(),
    });

    act(() =>
      root.render(
        <ParticleCanvas
          createScene={createScene}
          durationMs={100}
          onComplete={onComplete}
        />,
      ),
    );

    act(() => {
      flushFrame(16);
      flushFrame(66);
      flushFrame(116);
    });

    expect(onComplete).toHaveBeenCalledTimes(1);
    expect(rafCallbacks.size).toBe(0);
  });

  it("zeichnet bei prefers-reduced-motion ein ruhiges Standbild ohne requestAnimationFrame", () => {
    reducedMotionMatches = true;
    const drawReduced = vi.fn();
    const draw = vi.fn();
    const onComplete = vi.fn();
    const createScene = (): ParticleScene => ({
      init: vi.fn(),
      step: vi.fn(),
      draw,
      drawReduced,
    });

    act(() =>
      root.render(
        <ParticleCanvas
          createScene={createScene}
          durationMs={5000}
          onComplete={onComplete}
        />,
      ),
    );

    expect(requestAnimationFrameSpy).not.toHaveBeenCalled();
    expect(drawReduced).toHaveBeenCalledTimes(1);
    expect(draw).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
