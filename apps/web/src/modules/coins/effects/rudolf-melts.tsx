import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
  type ParticleSceneEnv,
} from "../../../ui";
import { createRng, type LoginEffectProps } from "./types";

interface Droplet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
}

function drawSnowmanState(
  ctx: CanvasRenderingContext2D,
  env: ParticleSceneEnv,
  melt: number,
) {
  const clamped = Math.max(0, Math.min(1, melt));
  const scale = Math.max(
    0.55,
    Math.min(1.15, Math.min(env.width, env.height) / 520),
  );
  const cx = env.width >= 820 ? env.width * 0.82 : env.width * 0.5;
  const groundY = env.height - 28 * scale;

  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(scale, scale);

  // Wachsende Pfütze
  const puddleRx = 26 + clamped * 68;
  const puddleRy = 7 + clamped * 12;
  ctx.save();
  ctx.globalAlpha *= 0.45 + clamped * 0.4;
  ctx.fillStyle = env.palette.blue;
  ctx.beginPath();
  ctx.ellipse(0, 0, puddleRx, puddleRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = env.palette.white;
  ctx.globalAlpha *= 0.55;
  ctx.beginPath();
  ctx.ellipse(
    -puddleRx * 0.2,
    -1,
    puddleRx * 0.55,
    puddleRy * 0.45,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();

  // Drei Schneekugeln, die nach unten zusammensacken
  const remain = Math.max(0.06, 1 - clamped * 0.92);
  const bottomRx = 42 * (0.65 + 0.35 * remain + clamped * 0.25);
  const bottomRy = 38 * remain;
  const midRx = 31 * (0.55 + 0.45 * remain);
  const midRy = 29 * remain;
  const headR = 22 * (0.25 + 0.75 * remain);

  const bottomY = -bottomRy + 4;
  const midY = bottomY - bottomRy * 0.72 - midRy * 0.75;
  const headY = midY - midRy * 0.72 - headR * 0.78;

  // Unterkörper
  ctx.fillStyle = env.palette.white;
  ctx.strokeStyle = env.palette.silver;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, bottomY, bottomRx, bottomRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Mittelkörper
  if (remain > 0.14) {
    ctx.beginPath();
    ctx.ellipse(0, midY, midRx, midRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Schal (sinkt mit)
  const scarfY = midY - midRy * 0.7;
  ctx.fillStyle = env.palette.danger;
  ctx.fillRect(-headR * 0.95, scarfY - 4, headR * 1.9, 8);
  ctx.fillRect(headR * 0.35, scarfY + 2, 7, 18 * remain + 4);

  // Kopf
  if (remain > 0.12) {
    ctx.fillStyle = env.palette.white;
    ctx.beginPath();
    ctx.arc(0, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Kohlenknöpfe & Augen sinken in die Pfütze
  const coalAlpha = Math.max(0.4, 1 - clamped * 0.35);
  ctx.save();
  ctx.globalAlpha *= coalAlpha;
  ctx.fillStyle = env.palette.black;
  const buttonBaseY = remain > 0.2 ? midY : -4;
  for (const offset of [-10, 0, 10]) {
    ctx.beginPath();
    ctx.arc(
      clamped * offset * 0.9,
      buttonBaseY + offset * remain,
      3.2,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  const eyeY = remain > 0.2 ? headY - headR * 0.22 : -7;
  ctx.beginPath();
  ctx.arc(-headR * 0.36 - clamped * 8, eyeY, 2.8, 0, Math.PI * 2);
  ctx.arc(headR * 0.36 + clamped * 6, eyeY, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Karottennase sinkt nach vorn
  ctx.save();
  const noseY = remain > 0.2 ? headY : -4;
  ctx.translate(clamped * 12, noseY);
  ctx.rotate(clamped * 0.65);
  ctx.fillStyle = env.palette.orange;
  ctx.beginPath();
  ctx.moveTo(0, -3.5);
  ctx.lineTo(22, 1);
  ctx.lineTo(0, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Zylinder kippt am Ende leicht auf die Pfütze
  ctx.save();
  const hatY = remain > 0.16 ? headY - headR * 0.92 : -8;
  ctx.translate(clamped * 16, hatY);
  ctx.rotate(clamped * 0.55);
  ctx.fillStyle = env.palette.anthracite;
  ctx.fillRect(-24, -4, 48, 6);
  ctx.fillRect(-15, -28, 30, 24);
  ctx.fillStyle = env.palette.orange;
  ctx.fillRect(-15, -9, 30, 5);
  ctx.restore();

  ctx.restore();
}

function createRudolfMeltsScene(): ParticleScene {
  let droplets: Droplet[] = [];
  let rng = createRng(909);

  const spawnDroplets = (env: ParticleSceneEnv) => {
    rng = createRng(909);
    const count = clampParticleCount(44, env.maxParticles);
    const cx = env.width >= 820 ? env.width * 0.82 : env.width * 0.5;
    const baseY = env.height - 95;
    droplets = Array.from({ length: count }, () => ({
      x: cx + (rng() - 0.5) * 90,
      y: baseY + (rng() - 0.5) * 60,
      vx: (rng() - 0.5) * 28,
      vy: 30 + rng() * 65,
      radius: 2 + rng() * 2.5,
      alpha: 0.45 + rng() * 0.45,
    }));
  };

  return {
    init(env) {
      spawnDroplets(env);
    },
    resize(env) {
      spawnDroplets(env);
    },
    step(dt, _elapsedMs, env) {
      const cx = env.width >= 820 ? env.width * 0.82 : env.width * 0.5;
      for (const drop of droplets) {
        drop.x += drop.vx * dt;
        drop.y += drop.vy * dt;
        if (drop.y > env.height - 20) {
          drop.x = cx + (rng() - 0.5) * 76;
          drop.y = env.height - 110 + rng() * 50;
        }
      }
    },
    draw(ctx, env, elapsedMs) {
      const progress = Math.min(
        1,
        elapsedMs / Math.max(1, env.durationMs * 0.88),
      );
      drawSnowmanState(ctx, env, progress);

      for (const drop of droplets) {
        ctx.save();
        ctx.globalAlpha *= drop.alpha * Math.max(0.2, 1 - progress * 0.6);
        ctx.fillStyle = env.palette.blue;
        ctx.beginPath();
        ctx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },
    drawReduced(ctx, env) {
      drawSnowmanState(ctx, env, 0.25);
    },
  };
}

export function RudolfMeltsEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createRudolfMeltsScene(), []);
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
