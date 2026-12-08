import type { PersonalValues } from "@ibso/shared";
import { sanitizePersonalText } from "@ibso/shared";
import { useId } from "react";

export type GraphicTemplateId =
  | "inspection"
  | "mug"
  | "shirt"
  | "mobile"
  | "desktop";

export interface GraphicSpec {
  id: GraphicTemplateId;
  width: number;
  height: number;
  fileBase: string;
  label: string;
}

export const GRAPHIC_SPECS: Record<GraphicTemplateId, GraphicSpec> = {
  inspection: {
    id: "inspection",
    width: 1024,
    height: 1024,
    fileBase: "ibso-pruefplakette",
    label: "Prüfplakette IBSO 1101",
  },
  mug: {
    id: "mug",
    width: 1200,
    height: 900,
    fileBase: "ibso-diensttasse",
    label: "IBSO-Diensttasse",
  },
  shirt: {
    id: "shirt",
    width: 1200,
    height: 900,
    fileBase: "ibso-dienstshirt",
    label: "IBSO-Dienstshirt",
  },
  mobile: {
    id: "mobile",
    width: 1080,
    height: 1920,
    fileBase: "ibso-blaupause-handy",
    label: "Blaupause fürs Handy",
  },
  desktop: {
    id: "desktop",
    width: 1920,
    height: 1080,
    fileBase: "ibso-fachwerk-desktop",
    label: "Fachwerk für den Desktop",
  },
};

const VALUE_TO_TEMPLATE: Record<string, GraphicTemplateId> = {
  "pruefplakette.png": "inspection",
  "diensttasse.jpg": "mug",
  "dienstshirt.jpg": "shirt",
  "blaupause-handy.png": "mobile",
  "fachwerk-desktop.png": "desktop",
};

export function resolveGraphicTemplate(
  itemId: string,
  itemValue: string | null,
): GraphicTemplateId | null {
  if (itemId in GRAPHIC_SPECS) return itemId as GraphicTemplateId;
  if (itemValue && itemValue in VALUE_TO_TEMPLATE) {
    return VALUE_TO_TEMPLATE[itemValue] ?? null;
  }
  return null;
}

export interface PersonalizedGraphicOptions {
  template: GraphicTemplateId;
  buyerName: string;
  buyerTitle: string;
  personalization?: PersonalValues | null;
}

export function escapeSvgText(value: string): string {
  return (
    value
      // biome-ignore lint/suspicious/noControlCharactersInRegex: Entfernt Steuerzeichen vor der XML-Maskierung
      .replace(/[\u0000-\u001F\u007F]+/g, " ")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;")
  );
}

function clampLabel(value: string, maxLength: number): string {
  const cleaned = sanitizePersonalText(value, maxLength);
  return cleaned;
}

export function resolveGraphicFlags(personalization?: PersonalValues | null) {
  const includeName =
    typeof personalization?.includeName === "boolean"
      ? personalization.includeName
      : true;
  const includeTitle =
    typeof personalization?.includeTitle === "boolean"
      ? personalization.includeTitle
      : true;
  return { includeName, includeTitle };
}

function resolveDisplayLines(options: PersonalizedGraphicOptions) {
  const { includeName, includeTitle } = resolveGraphicFlags(
    options.personalization,
  );
  const name = includeName ? clampLabel(options.buyerName, 40) : "";
  const title = includeTitle ? clampLabel(options.buyerTitle, 52) : "";
  return { name, title, includeName, includeTitle };
}

// Standalone SVG palette (mirrors IBSO tokens for self-contained PNG export)
const PALETTE = {
  black: "#0D0E0F",
  surface: "#171A1C",
  anthracite: "#383E42",
  grid: "#23282C",
  white: "#F5F5F2",
  muted: "#A7B0B6",
  orange: "#FF6600",
  neon: "#FFC27A",
  blue: "#00A0FF",
  blueprintBg: "#0C1D30",
  blueprintGrid: "#173452",
  blueprintLine: "#2B5B8A",
} as const;

const FONT_SANS = "'Archivo', 'Helvetica Neue', Arial, sans-serif";
const FONT_MONO = "'IBM Plex Mono', 'SFMono-Regular', Consolas, monospace";

function buildHazardPattern(id: string): string {
  return `<pattern id="${id}" width="32" height="32" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
    <rect width="16" height="32" fill="${PALETTE.orange}"/>
    <rect x="16" width="16" height="32" fill="${PALETTE.black}"/>
  </pattern>`;
}

export function buildPersonalizedSvg(
  options: PersonalizedGraphicOptions,
): string {
  const spec = GRAPHIC_SPECS[options.template];
  const { name, title } = resolveDisplayLines(options);
  const safeName = escapeSvgText(name.toUpperCase());
  const safeTitle = escapeSvgText(title.toUpperCase());

  if (options.template === "inspection") {
    const hasPersonal = Boolean(safeName || safeTitle);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 1024 1024">
  <defs>${buildHazardPattern("hz-insp")}</defs>
  <rect width="1024" height="1024" fill="${PALETTE.black}"/>
  <rect x="36" y="36" width="952" height="952" fill="${PALETTE.surface}" stroke="${PALETTE.orange}" stroke-width="12"/>
  <rect x="64" y="64" width="896" height="36" fill="url(#hz-insp)"/>
  <rect x="64" y="924" width="896" height="36" fill="url(#hz-insp)"/>
  <rect x="88" y="132" width="848" height="760" fill="none" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <text x="512" y="210" text-anchor="middle" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="28" font-weight="700" letter-spacing="6">IBSO · AMTLICHE PRÜFPLAKETTE</text>
  <line x1="140" y1="242" x2="884" y2="242" stroke="${PALETTE.anthracite}" stroke-width="3"/>
  <rect x="148" y="284" width="728" height="220" fill="${PALETTE.black}" stroke="${PALETTE.orange}" stroke-width="8"/>
  <text x="512" y="400" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="112" font-weight="900" letter-spacing="4">IBSO 1101</text>
  <rect x="242" y="434" width="540" height="46" fill="${PALETTE.orange}"/>
  <text x="512" y="466" text-anchor="middle" fill="${PALETTE.black}" font-family="${FONT_MONO}" font-size="24" font-weight="700" letter-spacing="4">NORMGERECHT GEPRÜFT</text>
  ${
    hasPersonal
      ? `<rect x="148" y="548" width="728" height="212" fill="${PALETTE.black}" stroke="${PALETTE.blue}" stroke-width="4"/>
  <text x="512" y="596" text-anchor="middle" fill="${PALETTE.blue}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">PRÜFZEICHEN INHABER</text>
  ${safeName ? `<text x="512" y="${safeTitle ? 668 : 684}" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="${safeName.length > 20 ? 36 : 48}" font-weight="900" letter-spacing="2">${safeName}</text>` : ""}
  ${safeTitle ? `<text x="512" y="${safeName ? 726 : 684}" text-anchor="middle" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="${safeTitle.length > 34 ? 20 : 24}" font-weight="700" letter-spacing="2">${safeTitle}</text>` : ""}`
      : `<rect x="148" y="548" width="728" height="212" fill="${PALETTE.black}" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <text x="512" y="644" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="40" font-weight="900" letter-spacing="3">BAUSTANDARD FREIGEGEBEN</text>
  <text x="512" y="704" text-anchor="middle" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="24" font-weight="700" letter-spacing="3">PRÜFSTELLE FFM-01</text>`
  }
  <text x="512" y="846" text-anchor="middle" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">SEKTOR MASSAGE-2(A-B)B · IBSO-OS</text>
</svg>`;
  }

  if (options.template === "mug") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 1200 900">
  <defs>
    ${buildHazardPattern("hz-mug")}
    <pattern id="grid-mug" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${PALETTE.grid}" stroke-width="1.5"/>
    </pattern>
  </defs>
  <rect width="1200" height="900" fill="${PALETTE.black}"/>
  <rect width="1200" height="900" fill="url(#grid-mug)"/>
  <rect x="32" y="32" width="1136" height="836" fill="none" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <text x="68" y="84" fill="${PALETTE.orange}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">IBSO · DIENSTGERÄT · TASSE M-01</text>
  <text x="1132" y="84" text-anchor="end" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="2">NORM IBSO 1101</text>
  <line x1="68" y1="108" x2="1132" y2="108" stroke="${PALETTE.anthracite}" stroke-width="2"/>
  <rect x="296" y="214" width="480" height="510" fill="#000000" opacity="0.55"/>
  <path d="M 760 280 H 896 V 586 H 760" fill="none" stroke="${PALETTE.anthracite}" stroke-width="48" stroke-linejoin="miter"/>
  <path d="M 760 280 H 896 V 586 H 760" fill="none" stroke="${PALETTE.surface}" stroke-width="34" stroke-linejoin="miter"/>
  <rect x="280" y="196" width="480" height="510" fill="${PALETTE.surface}" stroke="${PALETTE.white}" stroke-width="8"/>
  <rect x="280" y="196" width="480" height="28" fill="${PALETTE.orange}"/>
  <rect x="280" y="672" width="480" height="34" fill="url(#hz-mug)"/>
  <rect x="316" y="264" width="408" height="372" fill="${PALETTE.black}" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <text x="520" y="326" text-anchor="middle" fill="${PALETTE.orange}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="5">IBSO-OS</text>
  <text x="520" y="392" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="52" font-weight="900" letter-spacing="3">DIENSTTASSE</text>
  <line x1="356" y1="424" x2="684" y2="424" stroke="${PALETTE.orange}" stroke-width="4"/>
  ${safeName ? `<text x="520" y="${safeTitle ? 496 : 522}" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="${safeName.length > 16 ? 30 : 40}" font-weight="900" letter-spacing="2">${safeName}</text>` : ""}
  ${safeTitle ? `<text x="520" y="${safeName ? 548 : 522}" text-anchor="middle" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="${safeTitle.length > 30 ? 15 : 19}" font-weight="700" letter-spacing="1.5">${safeTitle}</text>` : ""}
  ${!safeName && !safeTitle ? `<text x="520" y="518" text-anchor="middle" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="3">STANDARDAUSFÜHRUNG</text>` : ""}
  <text x="520" y="612" text-anchor="middle" fill="${PALETTE.blue}" font-family="${FONT_MONO}" font-size="17" font-weight="700" letter-spacing="3">KAFFEE-FREIGABE STUFE 5</text>
  <line x1="68" y1="788" x2="1132" y2="788" stroke="${PALETTE.anthracite}" stroke-width="2"/>
  <text x="68" y="832" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="3">FÜLLMENGE 350 ML · KERAMIK SCHWARZ · SPÜLMASCHINENFEST</text>
</svg>`;
  }

  if (options.template === "shirt") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 1200 900">
  <defs>
    ${buildHazardPattern("hz-shirt")}
    <pattern id="grid-shirt" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="${PALETTE.grid}" stroke-width="1.5"/>
    </pattern>
  </defs>
  <rect width="1200" height="900" fill="${PALETTE.black}"/>
  <rect width="1200" height="900" fill="url(#grid-shirt)"/>
  <rect x="32" y="32" width="1136" height="836" fill="none" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <text x="68" y="84" fill="${PALETTE.orange}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">IBSO · DIENSTKLEIDUNG · SHIRT S-01</text>
  <text x="1132" y="84" text-anchor="end" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="2">PRÜFSTELLE FFM-01</text>
  <line x1="68" y1="108" x2="1132" y2="108" stroke="${PALETTE.anthracite}" stroke-width="2"/>
  <polygon points="416,174 510,174 550,226 650,226 690,174 784,174 960,284 892,424 808,382 808,748 392,748 392,382 308,424 240,284" fill="#000000" opacity="0.5" transform="translate(14,14)"/>
  <polygon points="416,174 510,174 550,226 650,226 690,174 784,174 960,284 892,424 808,382 808,748 392,748 392,382 308,424 240,284" fill="${PALETTE.surface}" stroke="${PALETTE.white}" stroke-width="8"/>
  <rect x="430" y="294" width="340" height="20" fill="url(#hz-shirt)"/>
  <text x="600" y="388" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="76" font-weight="900" letter-spacing="8">IBSO</text>
  <text x="600" y="426" text-anchor="middle" fill="${PALETTE.orange}" font-family="${FONT_MONO}" font-size="16" font-weight="700" letter-spacing="3">BAUSTANDARD ORGANISATION</text>
  <rect x="430" y="468" width="340" height="170" fill="${PALETTE.black}" stroke="${PALETTE.orange}" stroke-width="5"/>
  ${safeName ? `<text x="600" y="${safeTitle ? 536 : 562}" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="${safeName.length > 16 ? 26 : 36}" font-weight="900" letter-spacing="2">${safeName}</text>` : ""}
  ${safeTitle ? `<text x="600" y="${safeName ? 588 : 562}" text-anchor="middle" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="${safeTitle.length > 30 ? 14 : 17}" font-weight="700" letter-spacing="1.2">${safeTitle}</text>` : ""}
  ${!safeName && !safeTitle ? `<text x="600" y="562" text-anchor="middle" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="3">DIENSTAUSFÜHRUNG</text>` : ""}
  <line x1="68" y1="794" x2="1132" y2="794" stroke="${PALETTE.anthracite}" stroke-width="2"/>
  <text x="68" y="836" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="3">BAUMWOLLE 220 G/M² · ANTHRAZIT · NORM IBSO 1101</text>
</svg>`;
  }

  if (options.template === "mobile") {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 1080 1920">
  <defs>
    ${buildHazardPattern("hz-mobile")}
    <pattern id="bp-grid" width="60" height="60" patternUnits="userSpaceOnUse">
      <path d="M 60 0 L 0 0 0 60" fill="none" stroke="${PALETTE.blueprintGrid}" stroke-width="2"/>
    </pattern>
  </defs>
  <rect width="1080" height="1920" fill="${PALETTE.blueprintBg}"/>
  <rect width="1080" height="1920" fill="url(#bp-grid)"/>
  <rect x="48" y="48" width="984" height="1824" fill="none" stroke="${PALETTE.blue}" stroke-width="6"/>
  <rect x="48" y="48" width="984" height="24" fill="${PALETTE.orange}"/>
  <rect x="48" y="1848" width="984" height="24" fill="url(#hz-mobile)"/>
  <g stroke="${PALETTE.blueprintLine}" stroke-width="3" fill="none">
    <line x1="48" y1="360" x2="1032" y2="960"/>
    <line x1="1032" y1="360" x2="48" y2="960"/>
    <line x1="48" y1="960" x2="1032" y2="960"/>
    <line x1="540" y1="220" x2="540" y2="1280"/>
    <rect x="180" y="460" width="720" height="400" stroke="${PALETTE.blue}" stroke-width="4"/>
  </g>
  <text x="540" y="210" text-anchor="middle" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="28" font-weight="700" letter-spacing="6">BLAUPAUSE · SEKTOR MASSAGE-2(A-B)B</text>
  <rect x="180" y="460" width="720" height="400" fill="${PALETTE.blueprintBg}" fill-opacity="0.88" stroke="${PALETTE.white}" stroke-width="6"/>
  <text x="540" y="616" text-anchor="middle" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="112" font-weight="900" letter-spacing="10">IBSO-OS</text>
  <rect x="276" y="674" width="528" height="58" fill="${PALETTE.orange}"/>
  <text x="540" y="713" text-anchor="middle" fill="${PALETTE.black}" font-family="${FONT_MONO}" font-size="28" font-weight="700" letter-spacing="5">BAUSTANDARD 1101</text>
  <rect x="112" y="1320" width="856" height="400" fill="${PALETTE.black}" fill-opacity="0.88" stroke="${PALETTE.blue}" stroke-width="6"/>
  <rect x="112" y="1320" width="856" height="64" fill="${PALETTE.blue}"/>
  <text x="152" y="1362" fill="${PALETTE.black}" font-family="${FONT_MONO}" font-size="26" font-weight="700" letter-spacing="4">SCHRIFTFELD · PRÜFZEICHNUNG</text>
  <text x="152" y="1442" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="3">PROJEKT: INTERGALAKTISCHE BAUSTANDARD ORGANISATION</text>
  <line x1="152" y1="1474" x2="928" y2="1474" stroke="${PALETTE.anthracite}" stroke-width="2"/>
  ${
    safeName
      ? `<text x="152" y="1536" fill="${PALETTE.blue}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="3">BEARBEITER</text>
  <text x="152" y="1588" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="${safeName.length > 20 ? 36 : 48}" font-weight="900" letter-spacing="2">${safeName}</text>`
      : ""
  }
  ${safeTitle ? `<text x="152" y="${safeName ? 1646 : 1554}" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="${safeTitle.length > 34 ? 22 : 26}" font-weight="700" letter-spacing="2">${safeTitle}</text>` : ""}
  ${!safeName && !safeTitle ? `<text x="152" y="1576" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="40" font-weight="900" letter-spacing="3">FREIGEGEBENE VORLAGE</text>` : ""}
  <text x="152" y="1692" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="20" font-weight="700" letter-spacing="3">MASSSTAB 1:1 · STATUS: FREIGEGEBEN</text>
</svg>`;
  }

  // desktop (1920x1080)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${spec.width}" height="${spec.height}" viewBox="0 0 1920 1080">
  <defs>
    ${buildHazardPattern("hz-desk")}
    <pattern id="truss-desk" width="160" height="160" patternUnits="userSpaceOnUse">
      <path d="M 0 0 L 160 0 L 160 160 L 0 160 Z M 0 0 L 160 160 M 160 0 L 0 160" fill="none" stroke="${PALETTE.grid}" stroke-width="3"/>
    </pattern>
  </defs>
  <rect width="1920" height="1080" fill="${PALETTE.black}"/>
  <rect width="1920" height="1080" fill="url(#truss-desk)"/>
  <rect x="0" y="0" width="1920" height="16" fill="${PALETTE.orange}"/>
  <rect x="0" y="1064" width="1920" height="16" fill="url(#hz-desk)"/>
  <rect x="84" y="84" width="1752" height="912" fill="none" stroke="${PALETTE.anthracite}" stroke-width="4"/>
  <rect x="132" y="148" width="920" height="330" fill="${PALETTE.black}" fill-opacity="0.92" stroke="${PALETTE.orange}" stroke-width="8"/>
  <text x="176" y="218" fill="${PALETTE.orange}" font-family="${FONT_MONO}" font-size="26" font-weight="700" letter-spacing="6">MAINFRAME IBSO-01 · VERBUNDEN</text>
  <text x="176" y="346" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="124" font-weight="900" letter-spacing="8">IBSO-OS</text>
  <text x="176" y="424" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="24" font-weight="700" letter-spacing="4">INTERGALAKTISCHE BAUSTANDARD ORGANISATION</text>
  <rect x="1088" y="692" width="700" height="248" fill="${PALETTE.surface}" fill-opacity="0.96" stroke="${PALETTE.white}" stroke-width="6"/>
  <rect x="1088" y="692" width="700" height="14" fill="${PALETTE.orange}"/>
  <text x="1132" y="756" fill="${PALETTE.blue}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">ARBEITSPLATZ-KENNZEICHNUNG</text>
  ${safeName ? `<text x="1132" y="${safeTitle ? 828 : 848}" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="${safeName.length > 20 ? 38 : 52}" font-weight="900" letter-spacing="2">${safeName}</text>` : ""}
  ${safeTitle ? `<text x="1132" y="${safeName ? 884 : 848}" fill="${PALETTE.neon}" font-family="${FONT_MONO}" font-size="${safeTitle.length > 36 ? 20 : 24}" font-weight="700" letter-spacing="2">${safeTitle}</text>` : ""}
  ${!safeName && !safeTitle ? `<text x="1132" y="844" fill="${PALETTE.white}" font-family="${FONT_SANS}" font-size="44" font-weight="900" letter-spacing="3">SEKTOR MASSAGE-2(A-B)B</text>` : ""}
  <text x="132" y="936" fill="${PALETTE.muted}" font-family="${FONT_MONO}" font-size="22" font-weight="700" letter-spacing="4">FACHWERK-TERMINAL · NORM IBSO 1101</text>
</svg>`;
}

function buildDownloadFilename(
  template: GraphicTemplateId,
  buyerName: string,
  includeName: boolean,
): string {
  const base = GRAPHIC_SPECS[template].fileBase;
  if (!includeName) return `${base}.png`;
  const slug = buyerName
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
  return slug ? `${base}-${slug}.png` : `${base}.png`;
}

export async function renderSvgToPngBlob(
  svg: string,
  width: number,
  height: number,
): Promise<Blob> {
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () =>
        reject(new Error("Die Grafikvorlage konnte nicht gerendert werden."));
      image.src = svgUrl;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("Canvas-Kontext nicht verfügbar.");
    }
    context.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!pngBlob) {
      throw new Error("PNG-Export fehlgeschlagen.");
    }
    return pngBlob;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function downloadPersonalizedPng(
  options: PersonalizedGraphicOptions,
): Promise<void> {
  const spec = GRAPHIC_SPECS[options.template];
  const { includeName } = resolveGraphicFlags(options.personalization);
  const svg = buildPersonalizedSvg(options);
  const pngBlob = await renderSvgToPngBlob(svg, spec.width, spec.height);
  const pngUrl = URL.createObjectURL(pngBlob);
  try {
    const link = document.createElement("a");
    link.href = pngUrl;
    link.download = buildDownloadFilename(
      options.template,
      options.buyerName,
      includeName,
    );
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
  }
}

export function PersonalizedGraphicSvg({
  template,
  buyerName,
  buyerTitle,
  personalization,
  className,
}: PersonalizedGraphicOptions & { className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const hazardId = `hz-${template}-${uid}`;
  const gridId = `gr-${template}-${uid}`;
  const spec = GRAPHIC_SPECS[template];
  const { name, title } = resolveDisplayLines({
    template,
    buyerName,
    buyerTitle,
    personalization,
  });
  const displayName = name.toUpperCase();
  const displayTitle = title.toUpperCase();
  const ariaLabel = `Vorschau: ${spec.label}${displayName ? ` für ${name}` : ""}`;

  if (template === "inspection") {
    const hasPersonal = Boolean(displayName || displayTitle);
    return (
      <svg
        viewBox="0 0 1024 1024"
        role="img"
        aria-label={ariaLabel}
        className={className}
      >
        <defs>
          <pattern
            id={hazardId}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="16" height="32" fill={PALETTE.orange} />
            <rect x="16" width="16" height="32" fill={PALETTE.black} />
          </pattern>
        </defs>
        <rect width="1024" height="1024" fill={PALETTE.black} />
        <rect
          x="36"
          y="36"
          width="952"
          height="952"
          fill={PALETTE.surface}
          stroke={PALETTE.orange}
          strokeWidth="12"
        />
        <rect
          x="64"
          y="64"
          width="896"
          height="36"
          fill={`url(#${hazardId})`}
        />
        <rect
          x="64"
          y="924"
          width="896"
          height="36"
          fill={`url(#${hazardId})`}
        />
        <rect
          x="88"
          y="132"
          width="848"
          height="760"
          fill="none"
          stroke={PALETTE.anthracite}
          strokeWidth="4"
        />
        <text
          x="512"
          y="210"
          textAnchor="middle"
          fill={PALETTE.neon}
          fontFamily={FONT_MONO}
          fontSize="28"
          fontWeight="700"
          letterSpacing="6"
        >
          IBSO · AMTLICHE PRÜFPLAKETTE
        </text>
        <line
          x1="140"
          y1="242"
          x2="884"
          y2="242"
          stroke={PALETTE.anthracite}
          strokeWidth="3"
        />
        <rect
          x="148"
          y="284"
          width="728"
          height="220"
          fill={PALETTE.black}
          stroke={PALETTE.orange}
          strokeWidth="8"
        />
        <text
          x="512"
          y="400"
          textAnchor="middle"
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize="112"
          fontWeight="900"
          letterSpacing="4"
        >
          IBSO 1101
        </text>
        <rect x="242" y="434" width="540" height="46" fill={PALETTE.orange} />
        <text
          x="512"
          y="466"
          textAnchor="middle"
          fill={PALETTE.black}
          fontFamily={FONT_MONO}
          fontSize="24"
          fontWeight="700"
          letterSpacing="4"
        >
          NORMGERECHT GEPRÜFT
        </text>
        {hasPersonal ? (
          <>
            <rect
              x="148"
              y="548"
              width="728"
              height="212"
              fill={PALETTE.black}
              stroke={PALETTE.blue}
              strokeWidth="4"
            />
            <text
              x="512"
              y="596"
              textAnchor="middle"
              fill={PALETTE.blue}
              fontFamily={FONT_MONO}
              fontSize="22"
              fontWeight="700"
              letterSpacing="4"
            >
              PRÜFZEICHEN INHABER
            </text>
            {displayName && (
              <text
                x="512"
                y={displayTitle ? 668 : 684}
                textAnchor="middle"
                fill={PALETTE.white}
                fontFamily={FONT_SANS}
                fontSize={displayName.length > 20 ? 36 : 48}
                fontWeight="900"
                letterSpacing="2"
              >
                {displayName}
              </text>
            )}
            {displayTitle && (
              <text
                x="512"
                y={displayName ? 726 : 684}
                textAnchor="middle"
                fill={PALETTE.neon}
                fontFamily={FONT_MONO}
                fontSize={displayTitle.length > 34 ? 20 : 24}
                fontWeight="700"
                letterSpacing="2"
              >
                {displayTitle}
              </text>
            )}
          </>
        ) : (
          <>
            <rect
              x="148"
              y="548"
              width="728"
              height="212"
              fill={PALETTE.black}
              stroke={PALETTE.anthracite}
              strokeWidth="4"
            />
            <text
              x="512"
              y="644"
              textAnchor="middle"
              fill={PALETTE.white}
              fontFamily={FONT_SANS}
              fontSize="40"
              fontWeight="900"
              letterSpacing="3"
            >
              BAUSTANDARD FREIGEGEBEN
            </text>
            <text
              x="512"
              y="704"
              textAnchor="middle"
              fill={PALETTE.muted}
              fontFamily={FONT_MONO}
              fontSize="24"
              fontWeight="700"
              letterSpacing="3"
            >
              PRÜFSTELLE FFM-01
            </text>
          </>
        )}
        <text
          x="512"
          y="846"
          textAnchor="middle"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="22"
          fontWeight="700"
          letterSpacing="4"
        >
          SEKTOR MASSAGE-2(A-B)B · IBSO-OS
        </text>
      </svg>
    );
  }

  if (template === "mug") {
    return (
      <svg
        viewBox="0 0 1200 900"
        role="img"
        aria-label={ariaLabel}
        className={className}
      >
        <defs>
          <pattern
            id={hazardId}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="16" height="32" fill={PALETTE.orange} />
            <rect x="16" width="16" height="32" fill={PALETTE.black} />
          </pattern>
          <pattern
            id={gridId}
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke={PALETTE.grid}
              strokeWidth="1.5"
            />
          </pattern>
        </defs>
        <rect width="1200" height="900" fill={PALETTE.black} />
        <rect width="1200" height="900" fill={`url(#${gridId})`} />
        <rect
          x="32"
          y="32"
          width="1136"
          height="836"
          fill="none"
          stroke={PALETTE.anthracite}
          strokeWidth="4"
        />
        <text
          x="68"
          y="84"
          fill={PALETTE.orange}
          fontFamily={FONT_MONO}
          fontSize="22"
          fontWeight="700"
          letterSpacing="4"
        >
          IBSO · DIENSTGERÄT · TASSE M-01
        </text>
        <text
          x="1132"
          y="84"
          textAnchor="end"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="20"
          fontWeight="700"
          letterSpacing="2"
        >
          NORM IBSO 1101
        </text>
        <line
          x1="68"
          y1="108"
          x2="1132"
          y2="108"
          stroke={PALETTE.anthracite}
          strokeWidth="2"
        />
        <rect
          x="296"
          y="214"
          width="480"
          height="510"
          fill="#000000"
          opacity="0.55"
        />
        <path
          d="M 760 280 H 896 V 586 H 760"
          fill="none"
          stroke={PALETTE.anthracite}
          strokeWidth="48"
          strokeLinejoin="miter"
        />
        <path
          d="M 760 280 H 896 V 586 H 760"
          fill="none"
          stroke={PALETTE.surface}
          strokeWidth="34"
          strokeLinejoin="miter"
        />
        <rect
          x="280"
          y="196"
          width="480"
          height="510"
          fill={PALETTE.surface}
          stroke={PALETTE.white}
          strokeWidth="8"
        />
        <rect x="280" y="196" width="480" height="28" fill={PALETTE.orange} />
        <rect
          x="280"
          y="672"
          width="480"
          height="34"
          fill={`url(#${hazardId})`}
        />
        <rect
          x="316"
          y="264"
          width="408"
          height="372"
          fill={PALETTE.black}
          stroke={PALETTE.anthracite}
          strokeWidth="4"
        />
        <text
          x="520"
          y="326"
          textAnchor="middle"
          fill={PALETTE.orange}
          fontFamily={FONT_MONO}
          fontSize="22"
          fontWeight="700"
          letterSpacing="5"
        >
          IBSO-OS
        </text>
        <text
          x="520"
          y="392"
          textAnchor="middle"
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize="52"
          fontWeight="900"
          letterSpacing="3"
        >
          DIENSTTASSE
        </text>
        <line
          x1="356"
          y1="424"
          x2="684"
          y2="424"
          stroke={PALETTE.orange}
          strokeWidth="4"
        />
        {displayName && (
          <text
            x="520"
            y={displayTitle ? 496 : 522}
            textAnchor="middle"
            fill={PALETTE.white}
            fontFamily={FONT_SANS}
            fontSize={displayName.length > 16 ? 30 : 40}
            fontWeight="900"
            letterSpacing="2"
          >
            {displayName}
          </text>
        )}
        {displayTitle && (
          <text
            x="520"
            y={displayName ? 548 : 522}
            textAnchor="middle"
            fill={PALETTE.neon}
            fontFamily={FONT_MONO}
            fontSize={displayTitle.length > 30 ? 15 : 19}
            fontWeight="700"
            letterSpacing="1.5"
          >
            {displayTitle}
          </text>
        )}
        {!displayName && !displayTitle && (
          <text
            x="520"
            y="518"
            textAnchor="middle"
            fill={PALETTE.muted}
            fontFamily={FONT_MONO}
            fontSize="22"
            fontWeight="700"
            letterSpacing="3"
          >
            STANDARDAUSFÜHRUNG
          </text>
        )}
        <text
          x="520"
          y="612"
          textAnchor="middle"
          fill={PALETTE.blue}
          fontFamily={FONT_MONO}
          fontSize="17"
          fontWeight="700"
          letterSpacing="3"
        >
          KAFFEE-FREIGABE STUFE 5
        </text>
        <line
          x1="68"
          y1="788"
          x2="1132"
          y2="788"
          stroke={PALETTE.anthracite}
          strokeWidth="2"
        />
        <text
          x="68"
          y="832"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="20"
          fontWeight="700"
          letterSpacing="3"
        >
          FÜLLMENGE 350 ML · KERAMIK SCHWARZ · SPÜLMASCHINENFEST
        </text>
      </svg>
    );
  }

  if (template === "shirt") {
    return (
      <svg
        viewBox="0 0 1200 900"
        role="img"
        aria-label={ariaLabel}
        className={className}
      >
        <defs>
          <pattern
            id={hazardId}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="16" height="32" fill={PALETTE.orange} />
            <rect x="16" width="16" height="32" fill={PALETTE.black} />
          </pattern>
          <pattern
            id={gridId}
            width="40"
            height="40"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 40 0 L 0 0 0 40"
              fill="none"
              stroke={PALETTE.grid}
              strokeWidth="1.5"
            />
          </pattern>
        </defs>
        <rect width="1200" height="900" fill={PALETTE.black} />
        <rect width="1200" height="900" fill={`url(#${gridId})`} />
        <rect
          x="32"
          y="32"
          width="1136"
          height="836"
          fill="none"
          stroke={PALETTE.anthracite}
          strokeWidth="4"
        />
        <text
          x="68"
          y="84"
          fill={PALETTE.orange}
          fontFamily={FONT_MONO}
          fontSize="22"
          fontWeight="700"
          letterSpacing="4"
        >
          IBSO · DIENSTKLEIDUNG · SHIRT S-01
        </text>
        <text
          x="1132"
          y="84"
          textAnchor="end"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="20"
          fontWeight="700"
          letterSpacing="2"
        >
          PRÜFSTELLE FFM-01
        </text>
        <line
          x1="68"
          y1="108"
          x2="1132"
          y2="108"
          stroke={PALETTE.anthracite}
          strokeWidth="2"
        />
        <polygon
          points="416,174 510,174 550,226 650,226 690,174 784,174 960,284 892,424 808,382 808,748 392,748 392,382 308,424 240,284"
          fill="#000000"
          opacity="0.5"
          transform="translate(14,14)"
        />
        <polygon
          points="416,174 510,174 550,226 650,226 690,174 784,174 960,284 892,424 808,382 808,748 392,748 392,382 308,424 240,284"
          fill={PALETTE.surface}
          stroke={PALETTE.white}
          strokeWidth="8"
        />
        <rect
          x="430"
          y="294"
          width="340"
          height="20"
          fill={`url(#${hazardId})`}
        />
        <text
          x="600"
          y="388"
          textAnchor="middle"
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize="76"
          fontWeight="900"
          letterSpacing="8"
        >
          IBSO
        </text>
        <text
          x="600"
          y="426"
          textAnchor="middle"
          fill={PALETTE.orange}
          fontFamily={FONT_MONO}
          fontSize="16"
          fontWeight="700"
          letterSpacing="3"
        >
          BAUSTANDARD ORGANISATION
        </text>
        <rect
          x="430"
          y="468"
          width="340"
          height="170"
          fill={PALETTE.black}
          stroke={PALETTE.orange}
          strokeWidth="5"
        />
        {displayName && (
          <text
            x="600"
            y={displayTitle ? 536 : 562}
            textAnchor="middle"
            fill={PALETTE.white}
            fontFamily={FONT_SANS}
            fontSize={displayName.length > 16 ? 26 : 36}
            fontWeight="900"
            letterSpacing="2"
          >
            {displayName}
          </text>
        )}
        {displayTitle && (
          <text
            x="600"
            y={displayName ? 588 : 562}
            textAnchor="middle"
            fill={PALETTE.neon}
            fontFamily={FONT_MONO}
            fontSize={displayTitle.length > 30 ? 14 : 17}
            fontWeight="700"
            letterSpacing="1.2"
          >
            {displayTitle}
          </text>
        )}
        {!displayName && !displayTitle && (
          <text
            x="600"
            y="562"
            textAnchor="middle"
            fill={PALETTE.muted}
            fontFamily={FONT_MONO}
            fontSize="22"
            fontWeight="700"
            letterSpacing="3"
          >
            DIENSTAUSFÜHRUNG
          </text>
        )}
        <line
          x1="68"
          y1="794"
          x2="1132"
          y2="794"
          stroke={PALETTE.anthracite}
          strokeWidth="2"
        />
        <text
          x="68"
          y="836"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="20"
          fontWeight="700"
          letterSpacing="3"
        >
          BAUMWOLLE 220 G/M² · ANTHRAZIT · NORM IBSO 1101
        </text>
      </svg>
    );
  }

  if (template === "mobile") {
    return (
      <svg
        viewBox="0 0 1080 1920"
        role="img"
        aria-label={ariaLabel}
        className={className}
      >
        <defs>
          <pattern
            id={hazardId}
            width="32"
            height="32"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(-45)"
          >
            <rect width="16" height="32" fill={PALETTE.orange} />
            <rect x="16" width="16" height="32" fill={PALETTE.black} />
          </pattern>
          <pattern
            id={gridId}
            width="60"
            height="60"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 60 0 L 0 0 0 60"
              fill="none"
              stroke={PALETTE.blueprintGrid}
              strokeWidth="2"
            />
          </pattern>
        </defs>
        <rect width="1080" height="1920" fill={PALETTE.blueprintBg} />
        <rect width="1080" height="1920" fill={`url(#${gridId})`} />
        <rect
          x="48"
          y="48"
          width="984"
          height="1824"
          fill="none"
          stroke={PALETTE.blue}
          strokeWidth="6"
        />
        <rect x="48" y="48" width="984" height="24" fill={PALETTE.orange} />
        <rect
          x="48"
          y="1848"
          width="984"
          height="24"
          fill={`url(#${hazardId})`}
        />
        <g stroke={PALETTE.blueprintLine} strokeWidth="3" fill="none">
          <line x1="48" y1="360" x2="1032" y2="960" />
          <line x1="1032" y1="360" x2="48" y2="960" />
          <line x1="48" y1="960" x2="1032" y2="960" />
          <line x1="540" y1="220" x2="540" y2="1280" />
        </g>
        <text
          x="540"
          y="210"
          textAnchor="middle"
          fill={PALETTE.neon}
          fontFamily={FONT_MONO}
          fontSize="28"
          fontWeight="700"
          letterSpacing="6"
        >
          BLAUPAUSE · SEKTOR MASSAGE-2(A-B)B
        </text>
        <rect
          x="180"
          y="460"
          width="720"
          height="400"
          fill={PALETTE.blueprintBg}
          fillOpacity="0.88"
          stroke={PALETTE.white}
          strokeWidth="6"
        />
        <text
          x="540"
          y="616"
          textAnchor="middle"
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize="112"
          fontWeight="900"
          letterSpacing="10"
        >
          IBSO-OS
        </text>
        <rect x="276" y="674" width="528" height="58" fill={PALETTE.orange} />
        <text
          x="540"
          y="713"
          textAnchor="middle"
          fill={PALETTE.black}
          fontFamily={FONT_MONO}
          fontSize="28"
          fontWeight="700"
          letterSpacing="5"
        >
          BAUSTANDARD 1101
        </text>
        <rect
          x="112"
          y="1320"
          width="856"
          height="400"
          fill={PALETTE.black}
          fillOpacity="0.88"
          stroke={PALETTE.blue}
          strokeWidth="6"
        />
        <rect x="112" y="1320" width="856" height="64" fill={PALETTE.blue} />
        <text
          x="152"
          y="1362"
          fill={PALETTE.black}
          fontFamily={FONT_MONO}
          fontSize="26"
          fontWeight="700"
          letterSpacing="4"
        >
          SCHRIFTFELD · PRÜFZEICHNUNG
        </text>
        <text
          x="152"
          y="1442"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="22"
          fontWeight="700"
          letterSpacing="3"
        >
          PROJEKT: INTERGALAKTISCHE BAUSTANDARD ORGANISATION
        </text>
        <line
          x1="152"
          y1="1474"
          x2="928"
          y2="1474"
          stroke={PALETTE.anthracite}
          strokeWidth="2"
        />
        {displayName && (
          <>
            <text
              x="152"
              y="1536"
              fill={PALETTE.blue}
              fontFamily={FONT_MONO}
              fontSize="20"
              fontWeight="700"
              letterSpacing="3"
            >
              BEARBEITER
            </text>
            <text
              x="152"
              y="1588"
              fill={PALETTE.white}
              fontFamily={FONT_SANS}
              fontSize={displayName.length > 20 ? 36 : 48}
              fontWeight="900"
              letterSpacing="2"
            >
              {displayName}
            </text>
          </>
        )}
        {displayTitle && (
          <text
            x="152"
            y={displayName ? 1646 : 1554}
            fill={PALETTE.neon}
            fontFamily={FONT_MONO}
            fontSize={displayTitle.length > 34 ? 22 : 26}
            fontWeight="700"
            letterSpacing="2"
          >
            {displayTitle}
          </text>
        )}
        {!displayName && !displayTitle && (
          <text
            x="152"
            y="1576"
            fill={PALETTE.white}
            fontFamily={FONT_SANS}
            fontSize="40"
            fontWeight="900"
            letterSpacing="3"
          >
            FREIGEGEBENE VORLAGE
          </text>
        )}
        <text
          x="152"
          y="1692"
          fill={PALETTE.muted}
          fontFamily={FONT_MONO}
          fontSize="20"
          fontWeight="700"
          letterSpacing="3"
        >
          MASSSTAB 1:1 · STATUS: FREIGEGEBEN
        </text>
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 1920 1080"
      role="img"
      aria-label={ariaLabel}
      className={className}
    >
      <defs>
        <pattern
          id={hazardId}
          width="32"
          height="32"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(-45)"
        >
          <rect width="16" height="32" fill={PALETTE.orange} />
          <rect x="16" width="16" height="32" fill={PALETTE.black} />
        </pattern>
        <pattern
          id={gridId}
          width="160"
          height="160"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 0 0 L 160 0 L 160 160 L 0 160 Z M 0 0 L 160 160 M 160 0 L 0 160"
            fill="none"
            stroke={PALETTE.grid}
            strokeWidth="3"
          />
        </pattern>
      </defs>
      <rect width="1920" height="1080" fill={PALETTE.black} />
      <rect width="1920" height="1080" fill={`url(#${gridId})`} />
      <rect x="0" y="0" width="1920" height="16" fill={PALETTE.orange} />
      <rect
        x="0"
        y="1064"
        width="1920"
        height="16"
        fill={`url(#${hazardId})`}
      />
      <rect
        x="84"
        y="84"
        width="1752"
        height="912"
        fill="none"
        stroke={PALETTE.anthracite}
        strokeWidth="4"
      />
      <rect
        x="132"
        y="148"
        width="920"
        height="330"
        fill={PALETTE.black}
        fillOpacity="0.92"
        stroke={PALETTE.orange}
        strokeWidth="8"
      />
      <text
        x="176"
        y="218"
        fill={PALETTE.orange}
        fontFamily={FONT_MONO}
        fontSize="26"
        fontWeight="700"
        letterSpacing="6"
      >
        MAINFRAME IBSO-01 · VERBUNDEN
      </text>
      <text
        x="176"
        y="346"
        fill={PALETTE.white}
        fontFamily={FONT_SANS}
        fontSize="124"
        fontWeight="900"
        letterSpacing="8"
      >
        IBSO-OS
      </text>
      <text
        x="176"
        y="424"
        fill={PALETTE.muted}
        fontFamily={FONT_MONO}
        fontSize="24"
        fontWeight="700"
        letterSpacing="4"
      >
        INTERGALAKTISCHE BAUSTANDARD ORGANISATION
      </text>
      <rect
        x="1088"
        y="692"
        width="700"
        height="248"
        fill={PALETTE.surface}
        fillOpacity="0.96"
        stroke={PALETTE.white}
        strokeWidth="6"
      />
      <rect x="1088" y="692" width="700" height="14" fill={PALETTE.orange} />
      <text
        x="1132"
        y="756"
        fill={PALETTE.blue}
        fontFamily={FONT_MONO}
        fontSize="22"
        fontWeight="700"
        letterSpacing="4"
      >
        ARBEITSPLATZ-KENNZEICHNUNG
      </text>
      {displayName && (
        <text
          x="1132"
          y={displayTitle ? 828 : 848}
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize={displayName.length > 20 ? 38 : 52}
          fontWeight="900"
          letterSpacing="2"
        >
          {displayName}
        </text>
      )}
      {displayTitle && (
        <text
          x="1132"
          y={displayName ? 884 : 848}
          fill={PALETTE.neon}
          fontFamily={FONT_MONO}
          fontSize={displayTitle.length > 36 ? 20 : 24}
          fontWeight="700"
          letterSpacing="2"
        >
          {displayTitle}
        </text>
      )}
      {!displayName && !displayTitle && (
        <text
          x="1132"
          y="844"
          fill={PALETTE.white}
          fontFamily={FONT_SANS}
          fontSize="44"
          fontWeight="900"
          letterSpacing="3"
        >
          SEKTOR MASSAGE-2(A-B)B
        </text>
      )}
      <text
        x="132"
        y="936"
        fill={PALETTE.muted}
        fontFamily={FONT_MONO}
        fontSize="22"
        fontWeight="700"
        letterSpacing="4"
      >
        FACHWERK-TERMINAL · NORM IBSO 1101
      </text>
    </svg>
  );
}
