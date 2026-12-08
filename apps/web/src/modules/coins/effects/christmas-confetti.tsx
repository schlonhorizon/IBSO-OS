import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
} from "../../../ui";
import {
  createRng,
  drawGiftBox,
  drawStar,
  type LoginEffectProps,
} from "./types";

interface FestivePiece {
  kind: "star" | "gift";
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  swayPhase: number;
  swaySpeed: number;
  colorIndex: number;
}

function createChristmasConfettiScene(): ParticleScene {
  let pieces: FestivePiece[] = [];

  return {
    init(env) {
      const rng = createRng(2412);
      const count = clampParticleCount(90, env.maxParticles);
      pieces = Array.from({ length: count }, (_, index) => {
        const kind: "star" | "gift" = index % 3 === 0 ? "gift" : "star";
        return {
          kind,
          x: rng() * env.width,
          y: -28 - rng() * env.height * 0.9,
          vx: (rng() - 0.5) * 28,
          vy: (kind === "gift" ? 115 : 135) + rng() * 115,
          size: kind === "gift" ? 14 + rng() * 8 : 8 + rng() * 6,
          angle: rng() * Math.PI * 2,
          spin: (rng() - 0.5) * 3.2,
          swayPhase: rng() * Math.PI * 2,
          swaySpeed: 1.8 + rng() * 2,
          colorIndex: index % 5,
        };
      });
    },

    step(dt, elapsedMs, env) {
      const stopRespawn = elapsedMs > env.durationMs * 0.72;
      for (const piece of pieces) {
        piece.swayPhase += piece.swaySpeed * dt;
        piece.x += (piece.vx + Math.sin(piece.swayPhase) * 24) * dt;
        piece.y += piece.vy * dt;
        piece.angle += piece.spin * dt;

        if (!stopRespawn && piece.y > env.height + 32) {
          piece.y = -24;
          piece.x = ((piece.x % env.width) + env.width) % env.width;
        }
      }
    },

    draw(ctx, env) {
      const starColors = [
        env.palette.gold,
        env.palette.neon,
        env.palette.white,
        env.palette.danger,
        env.palette.success,
      ];
      const giftPairs: ReadonlyArray<readonly [string, string]> = [
        [env.palette.danger, env.palette.gold],
        [env.palette.success, env.palette.neon],
        [env.palette.orange, env.palette.white],
        [env.palette.blue, env.palette.gold],
        [env.palette.danger, env.palette.white],
      ];

      for (const piece of pieces) {
        if (piece.y < -36 || piece.y > env.height + 36) continue;
        ctx.save();
        ctx.translate(piece.x, piece.y);
        ctx.rotate(piece.angle);

        if (piece.kind === "gift") {
          const [box, ribbon] = giftPairs[piece.colorIndex] ?? [
            env.palette.danger,
            env.palette.gold,
          ];
          drawGiftBox(ctx, piece.size, box, ribbon);
        } else {
          ctx.fillStyle = starColors[piece.colorIndex] ?? env.palette.gold;
          drawStar(ctx, piece.size, piece.size * 0.45);
        }

        ctx.restore();
      }
    },

    drawReduced(ctx, env) {
      const rng = createRng(2413);
      const count = clampParticleCount(32, env.maxParticles);
      const starColors = [
        env.palette.gold,
        env.palette.neon,
        env.palette.white,
        env.palette.danger,
        env.palette.success,
      ];
      for (let i = 0; i < count; i++) {
        const x = ((i + 0.5) / count) * env.width;
        const y = (0.12 + rng() * 0.76) * env.height;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate((rng() - 0.5) * 0.8);
        if (i % 3 === 0) {
          drawGiftBox(
            ctx,
            16,
            i % 2 === 0 ? env.palette.danger : env.palette.success,
            env.palette.gold,
          );
        } else {
          ctx.fillStyle = starColors[i % starColors.length] ?? env.palette.gold;
          drawStar(ctx, 10, 4.5);
        }
        ctx.restore();
      }
    },
  };
}

export function ChristmasConfettiEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createChristmasConfettiScene(), []);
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
