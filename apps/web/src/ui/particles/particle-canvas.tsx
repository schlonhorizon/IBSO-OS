import { useEffect, useRef } from "react";
import { cn } from "../cn";
import {
  clampDpr,
  DEFAULT_EFFECT_DURATION_MS,
  MAX_DELTA_SECONDS,
  MAX_DPR,
  MAX_PARTICLES,
  type ParticleSceneEnv,
  type ParticleSceneFactory,
} from "./engine";
import { readParticlePalette } from "./tokens";

export type ParticleCanvasMode = "overlay" | "contained";

export interface ParticleCanvasProps {
  createScene: ParticleSceneFactory;
  durationMs?: number;
  onComplete?: () => void;
  mode?: ParticleCanvasMode;
  active?: boolean;
  maxParticles?: number;
  className?: string;
}

const FADE_OUT_MS = 500;

function readDimensions(
  canvas: HTMLCanvasElement,
  mode: ParticleCanvasMode,
): { width: number; height: number } {
  if (mode === "overlay") {
    const width =
      window.innerWidth || canvas.clientWidth || canvas.offsetWidth || 320;
    const height =
      window.innerHeight || canvas.clientHeight || canvas.offsetHeight || 240;
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }
  const rect = canvas.getBoundingClientRect();
  const parent = canvas.parentElement;
  const width = rect.width || canvas.clientWidth || parent?.clientWidth || 320;
  const height =
    rect.height || canvas.clientHeight || parent?.clientHeight || 180;
  return { width: Math.max(1, width), height: Math.max(1, height) };
}

function prefersReducedMotion(): {
  matches: boolean;
  query: MediaQueryList | null;
} {
  if (
    typeof window === "undefined" ||
    typeof window.matchMedia !== "function"
  ) {
    return { matches: false, query: null };
  }
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  return { matches: query.matches, query };
}

export function ParticleCanvas({
  createScene,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  onComplete,
  mode = "overlay",
  active = true,
  maxParticles = MAX_PARTICLES,
  className,
}: ParticleCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !active) return;

    const ctx = canvas.getContext("2d");
    const safeMaxParticles = Math.max(
      1,
      Math.min(Math.floor(maxParticles), MAX_PARTICLES),
    );
    const hasFiniteDuration = Number.isFinite(durationMs) && durationMs > 0;

    if (!ctx) {
      if (!hasFiniteDuration) return;
      const fallbackTimer = window.setTimeout(() => {
        onCompleteRef.current?.();
      }, durationMs);
      return () => {
        window.clearTimeout(fallbackTimer);
      };
    }

    let disposed = false;
    let completed = false;
    let rafId: number | null = null;
    let reducedTimer: number | null = null;
    let elapsedMs = 0;
    let lastFrameTime: number | null = null;

    const motion = prefersReducedMotion();
    let reducedMotion = motion.matches;

    const buildEnv = (): ParticleSceneEnv => {
      const { width, height } = readDimensions(canvas, mode);
      const dpr = clampDpr(window.devicePixelRatio, MAX_DPR);
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      if (typeof ctx.setTransform === "function") {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return {
        width,
        height,
        dpr,
        maxParticles: safeMaxParticles,
        durationMs,
        palette: readParticlePalette(canvas),
        reducedMotion,
      };
    };

    let env = buildEnv();
    const scene = createScene();
    scene.init(env);

    const drawStaticFrame = () => {
      ctx.clearRect(0, 0, env.width, env.height);
      ctx.save();
      if (scene.drawReduced) {
        scene.drawReduced(ctx, env);
      } else {
        const snapshotMs = hasFiniteDuration
          ? Math.min(durationMs * 0.35, 1600)
          : 1500;
        scene.draw(ctx, env, snapshotMs);
      }
      ctx.restore();
    };

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastFrameTime = null;
    };

    const stopReducedTimer = () => {
      if (reducedTimer !== null) {
        window.clearTimeout(reducedTimer);
        reducedTimer = null;
      }
    };

    const finish = () => {
      if (completed || disposed) return;
      completed = true;
      stopLoop();
      stopReducedTimer();
      ctx.clearRect(0, 0, env.width, env.height);
      onCompleteRef.current?.();
    };

    const tick = (now: number) => {
      rafId = null;
      if (disposed || completed || reducedMotion) return;
      if (document.hidden) {
        lastFrameTime = null;
        return;
      }

      const rawDtMs =
        lastFrameTime === null ? 16 : Math.max(0, now - lastFrameTime);
      lastFrameTime = now;
      const clampedDtMs = Math.min(rawDtMs, MAX_DELTA_SECONDS * 1000);
      elapsedMs += clampedDtMs;

      scene.step(clampedDtMs / 1000, elapsedMs, env);
      ctx.clearRect(0, 0, env.width, env.height);

      let fadeAlpha = 1;
      if (hasFiniteDuration && durationMs > FADE_OUT_MS) {
        const remaining = durationMs - elapsedMs;
        if (remaining < FADE_OUT_MS) {
          fadeAlpha = Math.max(0, remaining / FADE_OUT_MS);
        }
      }

      ctx.save();
      ctx.globalAlpha = fadeAlpha;
      scene.draw(ctx, env, elapsedMs);
      ctx.restore();

      if (hasFiniteDuration && elapsedMs >= durationMs) {
        finish();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    const startAnimated = () => {
      if (disposed || completed || reducedMotion || document.hidden) return;
      if (rafId === null) {
        lastFrameTime = null;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startReduced = () => {
      stopLoop();
      stopReducedTimer();
      drawStaticFrame();
      if (hasFiniteDuration && !completed) {
        const remaining = Math.max(0, durationMs - elapsedMs);
        reducedTimer = window.setTimeout(finish, remaining);
      }
    };

    const onVisibilityChange = () => {
      if (disposed || completed || reducedMotion) return;
      if (document.hidden) {
        stopLoop();
      } else {
        startAnimated();
      }
    };

    const onResize = () => {
      if (disposed || completed) return;
      env = buildEnv();
      scene.resize?.(env);
      if (reducedMotion) {
        drawStaticFrame();
      }
    };

    const onMotionChange = (event: MediaQueryListEvent) => {
      if (disposed || completed) return;
      reducedMotion = event.matches;
      env = { ...env, reducedMotion };
      if (reducedMotion) {
        startReduced();
      } else {
        stopReducedTimer();
        startAnimated();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("resize", onResize);
    motion.query?.addEventListener?.("change", onMotionChange);

    let resizeObserver: ResizeObserver | null = null;
    if (mode === "contained" && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        onResize();
      });
      resizeObserver.observe(canvas);
    }

    if (reducedMotion) {
      startReduced();
    } else {
      startAnimated();
    }

    return () => {
      disposed = true;
      stopLoop();
      stopReducedTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", onResize);
      motion.query?.removeEventListener?.("change", onMotionChange);
      resizeObserver?.disconnect();
      ctx.clearRect(0, 0, env.width, env.height);
    };
  }, [createScene, durationMs, mode, active, maxParticles]);

  return (
    <canvas
      ref={canvasRef}
      data-slot="particle-canvas"
      className={cn(
        "pointer-events-none block h-full w-full",
        mode === "overlay" ? "fixed inset-0 z-1" : "absolute inset-0",
        className,
      )}
    />
  );
}
