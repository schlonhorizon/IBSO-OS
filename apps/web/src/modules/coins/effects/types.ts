import type { ComponentType } from "react";
import type { ParticleCanvasMode } from "../../../ui";

export type LoginEffectId =
  | "confetti"
  | "christmas-confetti"
  | "snowfall"
  | "fireworks"
  | "fairy-lights"
  | "rudolf-melts";

export interface LoginEffectProps {
  onComplete?: () => void;
  durationMs?: number;
  mode?: ParticleCanvasMode;
  className?: string;
}

export interface LoginEffectDefinition {
  id: LoginEffectId;
  name: string;
  description: string;
  kicker: string;
  heading: string;
  ariaLabel: string;
  Component: ComponentType<LoginEffectProps>;
}

/** Deterministischer Zufallsgenerator für gleichmäßige Partikelverteilungen. */
export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

/** Zeichnet einen fünfzackigen Stern um den Ursprung. */
export function drawStar(
  ctx: CanvasRenderingContext2D,
  outerRadius: number,
  innerRadius: number,
  points = 5,
) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const radius = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  }
  ctx.closePath();
  ctx.fill();
}

/** Zeichnet eine stilisierte Geschenkbox mit Kreuzband und Schleife um den Ursprung. */
export function drawGiftBox(
  ctx: CanvasRenderingContext2D,
  size: number,
  boxColor: string,
  ribbonColor: string,
) {
  const half = size / 2;
  const ribbonWidth = Math.max(2, size * 0.22);

  ctx.fillStyle = boxColor;
  ctx.fillRect(-half, -half, size, size);

  ctx.fillStyle = ribbonColor;
  ctx.fillRect(-ribbonWidth / 2, -half, ribbonWidth, size);
  ctx.fillRect(-half, -ribbonWidth / 2, size, ribbonWidth);

  // Schleife oben auf der Box
  const bowOffset = size * 0.22;
  const bowRadius = Math.max(1.5, size * 0.16);
  ctx.beginPath();
  ctx.arc(-bowOffset, -half - bowRadius * 0.5, bowRadius, 0, Math.PI * 2);
  ctx.arc(bowOffset, -half - bowRadius * 0.5, bowRadius, 0, Math.PI * 2);
  ctx.fill();
}

/** Zeichnet eine sechszackige Schneeflocke um den Ursprung. */
export function drawSnowflake(
  ctx: CanvasRenderingContext2D,
  radius: number,
  color: string,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, radius * 0.16);
  ctx.lineCap = "round";

  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(cos * radius, sin * radius);
    ctx.stroke();

    // Kurze Seitenäste
    const branchDist = radius * 0.6;
    const branchLen = radius * 0.3;
    const bx = cos * branchDist;
    const by = sin * branchDist;
    for (const dir of [-1, 1]) {
      const ba = angle + dir * 0.65;
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(ba) * branchLen, by + Math.sin(ba) * branchLen);
      ctx.stroke();
    }
  }
}
