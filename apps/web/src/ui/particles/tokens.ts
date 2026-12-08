/**
 * Farbpalette für die Canvas-Partikel-Engine, gelesen aus CSS-Design-Tokens.
 * Enthält bewusst keine festen Farbwerte (Hex/RGB).
 */
export interface ParticlePalette {
  orange: string;
  neon: string;
  blue: string;
  white: string;
  black: string;
  anthracite: string;
  success: string;
  danger: string;
  gold: string;
  silver: string;
  bronze: string;
  accent: string;
  text: string;
  surface: string;
}

function readToken(
  elementStyle: CSSStyleDeclaration,
  rootStyle: CSSStyleDeclaration,
  token: string,
  fallback: string,
): string {
  const fromEl = elementStyle.getPropertyValue(token).trim();
  if (fromEl) return fromEl;
  const fromRoot = rootStyle.getPropertyValue(token).trim();
  if (fromRoot) return fromRoot;
  return fallback;
}

export function readParticlePalette(element: Element): ParticlePalette {
  const elementStyle = window.getComputedStyle(element);
  const rootStyle = window.getComputedStyle(document.documentElement);
  const baseFallback = elementStyle.color || rootStyle.color || "CanvasText";

  const orange = readToken(elementStyle, rootStyle, "--orange", baseFallback);
  const neon = readToken(elementStyle, rootStyle, "--neon", orange);
  const blue = readToken(elementStyle, rootStyle, "--blue", baseFallback);
  const white = readToken(elementStyle, rootStyle, "--white", baseFallback);
  const black = readToken(elementStyle, rootStyle, "--black", baseFallback);
  const anthracite = readToken(elementStyle, rootStyle, "--anthracite", black);
  const success = readToken(elementStyle, rootStyle, "--success", baseFallback);
  const danger = readToken(elementStyle, rootStyle, "--danger", orange);
  const gold = readToken(elementStyle, rootStyle, "--frame-gold", neon);
  const silver = readToken(elementStyle, rootStyle, "--frame-silver", white);
  const bronze = readToken(elementStyle, rootStyle, "--frame-bronze", orange);
  const accent = readToken(elementStyle, rootStyle, "--accent-text", orange);
  const text = readToken(elementStyle, rootStyle, "--text", baseFallback);
  const surface = readToken(elementStyle, rootStyle, "--surface", black);

  return {
    orange,
    neon,
    blue,
    white,
    black,
    anthracite,
    success,
    danger,
    gold,
    silver,
    bronze,
    accent,
    text,
    surface,
  };
}
