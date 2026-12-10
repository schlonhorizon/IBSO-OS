import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const TOKENS_CSS = readFileSync(
  resolve(import.meta.dirname, "tokens.css"),
  "utf8",
);
const EFFECTS_CSS = readFileSync(
  resolve(import.meta.dirname, "effects.css"),
  "utf8",
);
const BASE_CSS = readFileSync(resolve(import.meta.dirname, "base.css"), "utf8");
const AUTH_CSS = readFileSync(resolve(import.meta.dirname, "auth.css"), "utf8");

const TOKENS_CSS_CLEAN = TOKENS_CSS.replace(/\/\*[\s\S]*?\*\//g, "");

function parseBlockVars(css: string, marker: string): Record<string, string> {
  const start = css.indexOf(marker);
  if (start === -1) {
    throw new Error(`Block "${marker}" nicht in tokens.css gefunden.`);
  }
  const openBrace = css.indexOf("{", start);
  const closeBrace = css.indexOf("}", openBrace);
  const block = css.slice(openBrace + 1, closeBrace);
  const vars: Record<string, string> = {};
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)) {
    const [, name, value] = match;
    if (name && value) {
      vars[name] = value.trim();
    }
  }
  return vars;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length !== 6) {
    throw new Error(`Erwarte 6-stelligen Hex-Farbwert, erhalten: "${hex}"`);
  }
  return [
    Number.parseInt(clean.slice(0, 2), 16),
    Number.parseInt(clean.slice(2, 4), 16),
    Number.parseInt(clean.slice(4, 6), 16),
  ];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const rootVars = parseBlockVars(TOKENS_CSS_CLEAN, ":root {");
const darkVars = {
  ...rootVars,
  ...parseBlockVars(TOKENS_CSS_CLEAN, ':where([data-theme="dark"])'),
};
const lightVars = {
  ...rootVars,
  ...parseBlockVars(TOKENS_CSS_CLEAN, ':where([data-theme="light"])'),
};

const CORE_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["--on-orange", "--orange"],
  ["--on-orange", "--neon"],
  ["--on-blue", "--blue"],
  ["--white", "--black"],
  ["--neon", "--black"],
  ["--black", "--white"],
  ["--white", "--anthracite"],
];

const THEME_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["--text", "--bg"],
  ["--text", "--surface"],
  ["--text", "--surface-2"],
  ["--text", "--hover"],
  ["--text", "--input-bg"],
  ["--text-dim", "--bg"],
  ["--text-dim", "--surface"],
  ["--text-dim", "--surface-2"],
  ["--text-dim", "--hover"],
  ["--text-faint", "--bg"],
  ["--text-faint", "--surface"],
  ["--text-faint", "--hover"],
  ["--text-faint", "--input-bg"],
  ["--tile-ink", "--tile-bg"],
  ["--tile-dim", "--tile-bg"],
  ["--accent-text", "--bg"],
  ["--accent-text", "--surface"],
  ["--accent-text", "--hover"],
  ["--accent-text", "--tile-bg"],
  ["--link", "--bg"],
  ["--link", "--surface"],
  ["--danger", "--bg"],
  ["--danger", "--surface"],
  ["--success", "--bg"],
  ["--success", "--surface"],
  ["--warning", "--bg"],
  ["--warning", "--surface"],
  ["--warning", "--surface-2"],
  ["--on-warning", "--warning"],
  ["--on-danger", "--danger"],
  ["--on-success", "--success"],
  ["--bg", "--strong"],
];

const DARK_HEADER_PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["--white", "--black"],
  ["--text-dim", "--black"],
  ["--danger", "--black"],
  ["--success", "--black"],
];

describe("Design-Tokens & Kontrast (WCAG AA >= 4,5:1)", () => {
  it("erfüllt >= 4,5:1 für alle Grundfarben", () => {
    for (const [fg, bg] of CORE_PAIRS) {
      const ratio = contrastRatio(rootVars[fg] ?? "", rootVars[bg] ?? "");
      expect(ratio, `${fg} auf ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("erfüllt >= 4,5:1 für alle Farbpaare im Dunkelmodus (inkl. --on-success auf --success)", () => {
    for (const [fg, bg] of [...THEME_PAIRS, ...DARK_HEADER_PAIRS]) {
      const ratio = contrastRatio(darkVars[fg] ?? "", darkVars[bg] ?? "");
      expect(ratio, `dark: ${fg} auf ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("erfüllt >= 4,5:1 für alle Farbpaare im Hellmodus (inkl. --on-success auf --success)", () => {
    for (const [fg, bg] of THEME_PAIRS) {
      const ratio = contrastRatio(lightVars[fg] ?? "", lightVars[bg] ?? "");
      expect(ratio, `light: ${fg} auf ${bg}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("überschreibt in fx-enter nicht die eigenständige CSS-Eigenschaft translate", () => {
    const start = EFFECTS_CSS.indexOf("@keyframes fx-enter");
    expect(start).toBeGreaterThan(-1);
    const snippet = EFFECTS_CSS.slice(start, start + 260);
    expect(snippet).not.toMatch(/\btranslate\s*:/);
  });

  it("verwendet in fx-truss das Token --border-thin statt fester px-Werte", () => {
    const start = EFFECTS_CSS.indexOf("@utility fx-truss");
    expect(start).toBeGreaterThan(-1);
    const end = EFFECTS_CSS.indexOf("}", start);
    const snippet = EFFECTS_CSS.slice(start, end + 1);
    expect(snippet).toContain("var(--border-thin)");
    expect(snippet).not.toMatch(/\b\d+px\b/);
  });

  it("bezieht die Hero-Abdunklungen aus Effekt-Tokens (--hero-scrim, --hero-vignette)", () => {
    expect(rootVars["--hero-scrim"]).toContain("linear-gradient");
    expect(rootVars["--hero-vignette"]).toContain("linear-gradient");

    const shadeStart = EFFECTS_CSS.indexOf("@utility fx-hero-shade {");
    expect(shadeStart).toBeGreaterThan(-1);
    const shadeSnippet = EFFECTS_CSS.slice(
      shadeStart,
      EFFECTS_CSS.indexOf("}", shadeStart) + 1,
    );
    expect(shadeSnippet).toContain("var(--hero-scrim)");
    expect(shadeSnippet).not.toContain("linear-gradient");

    const wideStart = EFFECTS_CSS.indexOf("@utility fx-hero-shade-wide {");
    expect(wideStart).toBeGreaterThan(-1);
    const wideSnippet = EFFECTS_CSS.slice(
      wideStart,
      EFFECTS_CSS.indexOf("}", wideStart) + 1,
    );
    expect(wideSnippet).toContain("var(--hero-vignette)");
    expect(wideSnippet).not.toContain("linear-gradient");
  });

  it("definiert fx-spin über --dur-slow und stoppt Animationen bei prefers-reduced-motion", () => {
    const spinStart = EFFECTS_CSS.indexOf("@utility fx-spin");
    expect(spinStart).toBeGreaterThan(-1);
    const spinEnd = EFFECTS_CSS.indexOf("}", spinStart);
    expect(EFFECTS_CSS.slice(spinStart, spinEnd + 1)).toContain(
      "var(--dur-slow)",
    );

    const reducedStart = BASE_CSS.indexOf(
      "@media (prefers-reduced-motion: reduce)",
    );
    expect(reducedStart).toBeGreaterThan(-1);
    expect(BASE_CSS.slice(reducedStart)).toContain("animation: none");
  });

  it("entfernt die box-shadow-Hover-Transition am Boot-Überspringen-Knopf", () => {
    const skipStart = AUTH_CSS.indexOf(".boot-screen .boot-skip {");
    expect(skipStart).toBeGreaterThan(-1);
    const skipSection = AUTH_CSS.slice(skipStart);
    expect(skipSection).toContain("transition-property: transform, opacity;");
    expect(skipSection).toContain("box-shadow: none;");
    expect(skipSection).not.toMatch(/transition-property:[^;]*box-shadow/);
  });
});

describe("Diagramm-Palette", () => {
  const names = [
    ...Array.from({ length: 8 }, (_, i) => `--chart-series-${i + 1}`),
    "--chart-neutral",
  ];
  const CHARTS_CSS = readFileSync(
    resolve(import.meta.dirname, "../ui/charts/charts.css"),
    "utf8",
  );

  it("definiert alle Serienfarben als Hex-Tokens in Dunkel und Hell", () => {
    const dark = parseBlockVars(
      TOKENS_CSS_CLEAN,
      ':where([data-theme="dark"])',
    );
    const light = parseBlockVars(
      TOKENS_CSS_CLEAN,
      ':where([data-theme="light"])',
    );
    for (const name of names) {
      expect(dark[name], `dunkel ${name}`).toMatch(/^#[0-9a-f]{6}$/i);
      expect(light[name], `hell ${name}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(dark["--chart-series-1"]).toBe("#ff8a3d");
    expect(light["--chart-series-1"]).toBe("#a84300");
  });

  it("hat in charts.css keine festen Hex-Farben mehr", () => {
    expect(CHARTS_CSS).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});
