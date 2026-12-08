import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
} from "../../../ui";
import { createRng, drawSnowflake, type LoginEffectProps } from "./types";

interface Flake {
  x: number;
  y: number;
  vy: number;
  radius: number;
  angle: number;
  spin: number;
  driftAmp: number;
  driftPhase: number;
  driftSpeed: number;
  detailed: boolean;
  alpha: number;
  tone: "white" | "silver" | "blue";
}

function createSnowfallScene(): ParticleScene {
  let flakes: Flake[] = [];

  return {
    init(env) {
      const rng = createRng(7712);
      const count = clampParticleCount(140, env.maxParticles);
      flakes = Array.from({ length: count }, (_, index) => {
        const detailed = index % 4 === 0;
        const radius = detailed ? 6 + rng() * 5 : 2 + rng() * 3.2;
        const tone =
          index % 7 === 0 ? "blue" : index % 3 === 0 ? "silver" : "white";
        return {
          x: rng() * env.width,
          y: -20 - rng() * env.height * 0.9,
          vy: (detailed ? 58 : 72) + rng() * 78,
          radius,
          angle: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 1.4,
          driftAmp: 16 + rng() * 30,
          driftPhase: rng() * Math.PI * 2,
          driftSpeed: 1 + rng() * 1.8,
          detailed,
          alpha: 0.55 + rng() * 0.45,
          tone,
        };
      });
    },

    step(dt, elapsedMs, env) {
      const stopRespawn = elapsedMs > env.durationMs * 0.78;
      for (const flake of flakes) {
        flake.driftPhase += flake.driftSpeed * dt;
        flake.x += Math.sin(flake.driftPhase) * flake.driftAmp * dt;
        flake.y += flake.vy * dt;
        flake.angle += flake.spin * dt;

        if (flake.x < -16) flake.x = env.width + 16;
        if (flake.x > env.width + 16) flake.x = -16;

        if (!stopRespawn && flake.y > env.height + 20) {
          flake.y = -18;
        }
      }
    },

    draw(ctx, env) {
      for (const flake of flakes) {
        if (flake.y < -24 || flake.y > env.height + 24) continue;
        const color =
          flake.tone === "blue"
            ? env.palette.blue
            : flake.tone === "silver"
              ? env.palette.silver
              : env.palette.white;
        ctx.save();
        ctx.globalAlpha *= flake.alpha;
        ctx.translate(flake.x, flake.y);
        if (flake.detailed) {
          ctx.rotate(flake.angle);
          drawSnowflake(ctx, flake.radius, color);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(0, 0, flake.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    },

    drawReduced(ctx, env) {
      const rng = createRng(7713);
      const count = clampParticleCount(48, env.maxParticles);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count) * env.width;
        const y = (0.08 + rng() * 0.84) * env.height;
        const color = i % 5 === 0 ? env.palette.silver : env.palette.white;
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.translate(x, y);
        if (i % 3 === 0) {
          drawSnowflake(ctx, 8, color);
        } else {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(0, 0, 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    },
  };
}

export function SnowfallEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createSnowfallScene(), []);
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
