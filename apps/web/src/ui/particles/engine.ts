import type { ParticlePalette } from "./tokens";

export const MAX_PARTICLES = 200;
export const MAX_DPR = 2;
export const DEFAULT_EFFECT_DURATION_MS = 5000;
export const MAX_DELTA_SECONDS = 0.05;

export function clampParticleCount(count: number, max = MAX_PARTICLES): number {
  const safeMax = Math.max(0, Math.min(Math.floor(max), MAX_PARTICLES));
  if (!Number.isFinite(count) || count <= 0) return 0;
  return Math.min(Math.floor(count), safeMax);
}

export function clampDpr(dpr: number | undefined, max = MAX_DPR): number {
  if (typeof dpr !== "number" || !Number.isFinite(dpr) || dpr <= 0) {
    return 1;
  }
  return Math.min(dpr, max);
}

export interface ParticleSceneEnv {
  width: number;
  height: number;
  dpr: number;
  maxParticles: number;
  durationMs: number;
  palette: ParticlePalette;
  reducedMotion: boolean;
}

export interface ParticleScene {
  init: (env: ParticleSceneEnv) => void;
  step: (dtSeconds: number, elapsedMs: number, env: ParticleSceneEnv) => void;
  draw: (
    ctx: CanvasRenderingContext2D,
    env: ParticleSceneEnv,
    elapsedMs: number,
  ) => void;
  drawReduced?: (ctx: CanvasRenderingContext2D, env: ParticleSceneEnv) => void;
  resize?: (env: ParticleSceneEnv) => void;
}

export type ParticleSceneFactory = () => ParticleScene;
