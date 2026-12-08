import { ParticleCanvas, type ParticleScene } from "../../ui";

function createSnowScene(): ParticleScene {
  let flakes: { x: number; y: number; radius: number; speed: number }[] = [];

  return {
    init({ maxParticles }) {
      flakes = Array.from({ length: maxParticles }, (_, index) => ({
        x: ((index + 0.5) * 0.618034) % 1,
        y: ((index + 0.5) * 0.414214) % 1,
        radius: 1 + (index % 4) * 0.6,
        speed: 14 + (index % 9) * 4,
      }));
    },
    step(dt, _elapsed, { height }) {
      for (const flake of flakes) {
        flake.y = (flake.y + (dt * flake.speed) / height) % 1;
      }
    },
    draw(ctx, { width, height, palette }) {
      ctx.fillStyle = palette.blue;
      ctx.beginPath();
      for (const { x, y, radius } of flakes) {
        const px = x * width + Math.sin(y * Math.PI * 2) * radius * 2;
        const py = y * height;
        ctx.moveTo(px + radius, py);
        ctx.arc(px, py, radius, 0, Math.PI * 2);
      }
      ctx.fill();
    },
  };
}

export function WinterSkinSnow() {
  return (
    <div aria-hidden="true" className="winter-skin-snow">
      <ParticleCanvas
        createScene={createSnowScene}
        mode="contained"
        durationMs={Infinity}
        maxParticles={56}
      />
    </div>
  );
}
