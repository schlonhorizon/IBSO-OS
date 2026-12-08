import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
  type ParticleSceneEnv,
} from "../../../ui";
import type { LoginEffectProps } from "./types";

interface Bulb {
  t: number;
  strand: number;
  colorIndex: number;
  phase: number;
  speed: number;
}

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - (1 - clamped) ** 3;
}

function strandPoint(
  t: number,
  width: number,
  baseY: number,
  sag: number,
  swags: number,
): { x: number; y: number } {
  const x = t * width;
  const local = (t * swags) % 1;
  const parabola = 4 * local * (1 - local);
  return { x, y: baseY + parabola * sag };
}

function createFairyLightsScene(): ParticleScene {
  let bulbs: Bulb[] = [];

  const buildBulbs = (env: ParticleSceneEnv) => {
    const perStrand = Math.max(8, Math.min(26, Math.floor(env.width / 56)));
    const total = clampParticleCount(perStrand * 2, env.maxParticles);
    const countStrand0 = Math.ceil(total / 2);
    const countStrand1 = total - countStrand0;

    const list: Bulb[] = [];
    for (let i = 0; i < countStrand0; i++) {
      list.push({
        t: (i + 0.5) / countStrand0,
        strand: 0,
        colorIndex: i % 6,
        phase: i * 0.7,
        speed: 3.4 + (i % 4) * 0.75,
      });
    }
    for (let i = 0; i < countStrand1; i++) {
      list.push({
        t: (i + 0.5) / Math.max(1, countStrand1),
        strand: 1,
        colorIndex: (i + 2) % 6,
        phase: i * 0.9 + 1.1,
        speed: 2.9 + (i % 3) * 0.85,
      });
    }
    bulbs = list;
  };

  const renderStrands = (
    ctx: CanvasRenderingContext2D,
    env: ParticleSceneEnv,
    dropOffset: number,
    timeSec: number,
    twinkle: boolean,
  ) => {
    const colors = [
      env.palette.orange,
      env.palette.neon,
      env.palette.danger,
      env.palette.success,
      env.palette.blue,
      env.palette.gold,
    ];
    const swags = env.width < 520 ? 2 : 3;
    const strandConfigs = [
      { baseY: 10 + dropOffset, sag: Math.min(64, env.height * 0.14) },
      { baseY: 28 + dropOffset * 1.15, sag: Math.min(92, env.height * 0.2) },
    ];

    for (const cfg of strandConfigs) {
      ctx.save();
      ctx.strokeStyle = env.palette.anthracite;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const pt = strandPoint(i / steps, env.width, cfg.baseY, cfg.sag, swags);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    for (const bulb of bulbs) {
      const cfg = strandConfigs[bulb.strand] ?? strandConfigs[0];
      if (!cfg) continue;
      const pt = strandPoint(bulb.t, env.width, cfg.baseY, cfg.sag, swags);
      const color = colors[bulb.colorIndex] ?? env.palette.neon;
      const pulse = twinkle
        ? 0.55 + 0.45 * Math.sin(timeSec * bulb.speed + bulb.phase)
        : 0.9;

      ctx.save();
      ctx.translate(pt.x, pt.y);

      // Fassung
      ctx.fillStyle = env.palette.anthracite;
      ctx.fillRect(-3, -1, 6, 5);

      // Lichtschein
      ctx.save();
      ctx.globalAlpha *= 0.28 * pulse;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(0, 10, 14 + pulse * 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Glühbirne
      ctx.globalAlpha *= 0.55 + 0.45 * pulse;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 10, 5.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Heller Kern
      ctx.fillStyle = env.palette.white;
      ctx.globalAlpha *= 0.65;
      ctx.beginPath();
      ctx.arc(-1.5, 8, 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  };

  return {
    init(env) {
      buildBulbs(env);
    },
    resize(env) {
      buildBulbs(env);
    },
    step() {
      // Zeitbasiertes Zeichnen in draw()
    },
    draw(ctx, env, elapsedMs) {
      const enterProgress = easeOutCubic(elapsedMs / 850);
      const exitStart = Math.max(0, env.durationMs - 700);
      const exitProgress =
        elapsedMs > exitStart ? easeOutCubic((elapsedMs - exitStart) / 700) : 0;
      const hiddenY = -Math.min(130, env.height * 0.28);
      const dropOffset = hiddenY * (1 - enterProgress) + hiddenY * exitProgress;

      renderStrands(ctx, env, dropOffset, elapsedMs / 1000, true);
    },
    drawReduced(ctx, env) {
      renderStrands(ctx, env, 0, 0, false);
    },
  };
}

export function FairyLightsEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createFairyLightsScene(), []);
  return (
    <ParticleCanvas
      createScene={createScene}
      durationMs={durationMs}
      onComplete={onComplete}
      mode={mode}
      className={className}
    />
  );
}
