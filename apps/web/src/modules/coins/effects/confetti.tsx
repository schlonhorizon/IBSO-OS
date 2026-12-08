import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
} from "../../../ui";
import { createRng, type LoginEffectProps } from "./types";

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  angle: number;
  spin: number;
  wobblePhase: number;
  wobbleSpeed: number;
  flipPhase: number;
  flipSpeed: number;
  colorIndex: number;
}

function createConfettiScene(): ParticleScene {
  let pieces: ConfettiPiece[] = [];

  const getColors = (
    palette: Parameters<ParticleScene["draw"]>[1]["palette"],
  ) => [
    palette.orange,
    palette.neon,
    palette.blue,
    palette.white,
    palette.success,
  ];

  return {
    init(env) {
      const rng = createRng(10485);
      const count = clampParticleCount(120, env.maxParticles);
      pieces = Array.from({ length: count }, (_, index) => ({
        x: rng() * env.width,
        y: -24 - rng() * env.height * 0.85,
        vx: (rng() - 0.5) * 42,
        vy: 145 + rng() * 165,
        width: 8 + rng() * 5,
        height: 14 + rng() * 7,
        angle: rng() * Math.PI * 2,
        spin: (rng() - 0.5) * 6.5,
        wobblePhase: rng() * Math.PI * 2,
        wobbleSpeed: 2.2 + rng() * 2.4,
        flipPhase: rng() * Math.PI * 2,
        flipSpeed: 4 + rng() * 4.5,
        colorIndex: index % 5,
      }));
    },

    step(dt, elapsedMs, env) {
      const stopRespawn = elapsedMs > env.durationMs * 0.72;
      for (const piece of pieces) {
        piece.wobblePhase += piece.wobbleSpeed * dt;
        piece.flipPhase += piece.flipSpeed * dt;
        piece.x += (piece.vx + Math.sin(piece.wobblePhase) * 32) * dt;
        piece.y += piece.vy * dt;
        piece.angle += piece.spin * dt;

        if (!stopRespawn && piece.y > env.height + 24) {
          piece.y = -20;
          piece.x = ((piece.x % env.width) + env.width) % env.width;
        }
      }
    },

    draw(ctx, env) {
      const colors = getColors(env.palette);
      for (const piece of pieces) {
        if (piece.y < -30 || piece.y > env.height + 30) continue;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.angle);
        const scaleX = Math.max(0.25, Math.abs(Math.cos(piece.flipPhase)));
        ctx.scale(scaleX, 1);
        ctx.fillStyle = colors[piece.colorIndex] ?? env.palette.orange;
        ctx.fillRect(
          -piece.width / 2,
          -piece.height / 2,
          piece.width,
          piece.height,
        );
        ctx.restore();
      }
    },

    drawReduced(ctx, env) {
      const colors = getColors(env.palette);
      const rng = createRng(10486);
      const count = clampParticleCount(40, env.maxParticles);
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count) * env.width;
        const y = (0.1 + rng() * 0.8) * env.height;
        const w = 9 + rng() * 4;
        const h = 15 + rng() * 5;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rng() - 0.5) * 1.4);
        ctx.fillStyle = colors[i % colors.length] ?? env.palette.orange;
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.restore();
      }
    },
  };
}

export function ConfettiEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createConfettiScene(), []);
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
