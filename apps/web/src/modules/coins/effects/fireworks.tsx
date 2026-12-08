import { useCallback } from "react";
import {
  clampParticleCount,
  DEFAULT_EFFECT_DURATION_MS,
  ParticleCanvas,
  type ParticleScene,
} from "../../../ui";
import { createRng, drawStar, type LoginEffectProps } from "./types";

interface Rocket {
  launchAtMs: number;
  launched: boolean;
  exploded: boolean;
  x: number;
  y: number;
  targetY: number;
  vy: number;
  colorIndex: number;
}

interface Spark {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  colorIndex: number;
  star: boolean;
}

function createFireworksScene(): ParticleScene {
  let rockets: Rocket[] = [];
  let sparks: Spark[] = [];
  let rng = createRng(3112);

  const getColors = (
    palette: Parameters<ParticleScene["draw"]>[1]["palette"],
  ) => [
    palette.orange,
    palette.neon,
    palette.blue,
    palette.danger,
    palette.success,
    palette.gold,
    palette.white,
  ];

  const burst = (rocket: Rocket, maxParticles: number) => {
    const budget = Math.max(0, maxParticles - sparks.length);
    const count = Math.min(30, budget);
    for (let i = 0; i < count; i++) {
      const angle =
        (i / Math.max(1, count)) * Math.PI * 2 + (rng() - 0.5) * 0.2;
      const speed = 75 + rng() * 145;
      sparks.push({
        x: rocket.x,
        y: rocket.y,
        prevX: rocket.x,
        prevY: rocket.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.95 + rng() * 0.65,
        size: 2.5 + rng() * 2.5,
        colorIndex: i % 4 === 0 ? 6 : rocket.colorIndex,
        star: i % 5 === 0,
      });
    }
  };

  return {
    init(env) {
      rng = createRng(3112);
      sparks = [];
      const launchTimes = [150, 620, 1180, 1750, 2320, 2900];
      const xSlots = [0.22, 0.78, 0.5, 0.3, 0.7, 0.52];
      rockets = launchTimes.map((launchAtMs, index) => ({
        launchAtMs,
        launched: false,
        exploded: false,
        x:
          env.width * (xSlots[index] ?? 0.5) + (rng() - 0.5) * env.width * 0.08,
        y: env.height + 12,
        targetY: env.height * (0.2 + rng() * 0.28),
        vy: -(env.height * 0.95 + 160),
        colorIndex: index % 6,
      }));
    },

    step(dt, elapsedMs, env) {
      const maxParticles = clampParticleCount(
        env.maxParticles,
        env.maxParticles,
      );
      for (const rocket of rockets) {
        if (rocket.exploded) continue;
        if (!rocket.launched && elapsedMs >= rocket.launchAtMs) {
          rocket.launched = true;
        }
        if (!rocket.launched) continue;
        rocket.y += rocket.vy * dt;
        rocket.vy *= 0.985;
        if (rocket.y <= rocket.targetY || rocket.vy > -80) {
          rocket.exploded = true;
          burst(rocket, maxParticles);
        }
      }

      const nextSparks: Spark[] = [];
      for (const spark of sparks) {
        spark.age += dt;
        if (spark.age >= spark.life) continue;
        spark.prevX = spark.x;
        spark.prevY = spark.y;
        spark.vx *= 0.96;
        spark.vy = spark.vy * 0.96 + 150 * dt;
        spark.x += spark.vx * dt;
        spark.y += spark.vy * dt;
        nextSparks.push(spark);
      }
      sparks = nextSparks;
    },

    draw(ctx, env) {
      const colors = getColors(env.palette);

      for (const rocket of rockets) {
        if (!rocket.launched || rocket.exploded) continue;
        const color = colors[rocket.colorIndex] ?? env.palette.orange;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(rocket.x, rocket.y);
        ctx.lineTo(rocket.x, rocket.y + 18);
        ctx.stroke();
        ctx.fillStyle = env.palette.white;
        ctx.beginPath();
        ctx.arc(rocket.x, rocket.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (const spark of sparks) {
        const alpha = Math.max(0, 1 - spark.age / spark.life);
        const color = colors[spark.colorIndex] ?? env.palette.neon;
        ctx.save();
        ctx.globalAlpha *= alpha;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.2, spark.size * 0.55);
        ctx.beginPath();
        ctx.moveTo(spark.prevX, spark.prevY);
        ctx.lineTo(spark.x, spark.y);
        ctx.stroke();

        ctx.fillStyle = color;
        if (spark.star) {
          ctx.translate(spark.x, spark.y);
          drawStar(ctx, spark.size * 1.4, spark.size * 0.6);
        } else {
          ctx.beginPath();
          ctx.arc(spark.x, spark.y, spark.size * 0.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    },

    drawReduced(ctx, env) {
      const colors = getColors(env.palette);
      const bursts = [
        {
          x: env.width * 0.26,
          y: env.height * 0.3,
          color: colors[0] ?? env.palette.orange,
        },
        {
          x: env.width * 0.74,
          y: env.height * 0.28,
          color: colors[2] ?? env.palette.blue,
        },
        {
          x: env.width * 0.5,
          y: env.height * 0.22,
          color: colors[5] ?? env.palette.gold,
        },
      ];
      for (const b of bursts) {
        const rays = 14;
        for (let i = 0; i < rays; i++) {
          const angle = (i / rays) * Math.PI * 2;
          const dist = Math.min(env.width, env.height) * 0.1;
          const ex = b.x + Math.cos(angle) * dist;
          const ey = b.y + Math.sin(angle) * dist;
          ctx.save();
          ctx.strokeStyle = b.color;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(b.x + Math.cos(angle) * 10, b.y + Math.sin(angle) * 10);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.fillStyle = i % 2 === 0 ? env.palette.white : b.color;
          ctx.translate(ex, ey);
          drawStar(ctx, 5, 2.2);
          ctx.restore();
        }
      }
    },
  };
}

export function FireworksEffect({
  onComplete,
  durationMs = DEFAULT_EFFECT_DURATION_MS,
  mode = "overlay",
  className,
}: LoginEffectProps) {
  const createScene = useCallback(() => createFireworksScene(), []);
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
