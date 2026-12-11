import type { ComponentType, ReactNode, SVGProps } from "react";
import type { RouteObject } from "react-router";
import { manifest as coins } from "./modules/coins";
import { manifest as feed } from "./modules/feed";
import { manifest as normen } from "./modules/normen";
import { manifest as planer } from "./modules/planer";
import { manifest as spielstand } from "./modules/spielstand";
import { manifest as tafeln } from "./modules/tafeln";
import { manifest as team } from "./modules/team";
import { manifest as werke } from "./modules/werke";

export interface ModuleMenuSubItem {
  to: string;
  label: string;
  end?: boolean;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
}

export type ModuleMenuPosition = "left" | "right";

export interface ModuleMenuItem {
  to?: string;
  label: string;
  order: number;
  end?: boolean;
  accent?: boolean;
  position?: ModuleMenuPosition;
  /** Id einer Navigationsgruppe; die Kopfzeile fasst Einträge mit gleicher Id in einem Dropdown zusammen. */
  group?: string;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
  items?: readonly ModuleMenuSubItem[];
}

export interface ModuleNavEntry {
  label: string;
  order: number;
  to?: string;
  end?: boolean;
  accent?: boolean;
  /** Id einer Navigationsgruppe (siehe `ModuleMenuItem.group`). */
  group?: string;
  /** Kleines Logo vor der Beschriftung in der Kopfzeile (dekorativ). */
  logo?: ComponentType<SVGProps<SVGSVGElement>>;
}

export interface ShellProviderProps {
  children: ReactNode;
  availableRoutes: ReadonlySet<string>;
}

export interface ShellSlots {
  Provider?: ComponentType<ShellProviderProps>;
  headerControl?: ComponentType;
  headerControlAlwaysVisible?: boolean;
  belowHeader?: ComponentType;
  belowMain?: ComponentType;
  overlay?: ComponentType;
}

export type HubWidgetSize = "normal" | "wide" | "side";

/**
 * Beitrag eines Moduls zur Startseite (Hub). Der Kern rendert nur, was Module
 * hier anmelden; Pfade und Inhalte kennt er nicht.
 */
export interface ModuleHub {
  /**
   * Kopfbereich über der ganzen Startseite (volle Breite, über Begrüßung und
   * Kacheln). Der Kern rendert genau einen: den ersten angemeldeten in der
   * Modulreihenfolge. Eigener Ladezustand und Fehlerrahmen.
   */
  hero?: ComponentType;
  /** Panel im Raster unter den App-Kacheln. Eigener Ladezustand und Fehlerrahmen je Widget. */
  widget?: ComponentType;
  /** Position im Widget-Raster (aufsteigend, Standard 100). */
  widgetOrder?: number;
  /**
   * `wide` belegt auf breiten Bildschirmen die ganze Rasterzeile; `side` steht ab `lg`
   * in der schmalen Spalte neben den App-Kacheln (unter `lg` direkt unter den Apps).
   * Standard `normal`.
   */
  widgetSize?: HubWidgetSize;
  /** Kleine Kennzahl in der App-Kachel des Moduls (z. B. „4 in Betrieb“). */
  tileMetric?: ComponentType;
  /**
   * App-Kachel für ein Modul ohne Navigationseintrag (z. B. Feed, das nur ein
   * Icon in der Kopfzeile hat). `order` ordnet die Kachel zwischen die Kacheln
   * der Module mit Navigationseintrag (gleiche Skala wie `nav.order`). Module mit
   * Navigationseintrag behalten ihre Kachel; dieses Feld gilt dann nicht.
   */
  tile?: { to: string; order: number };
}

/**
 * Eintrag im Menü „+ Neu“ der Kopfzeile. Das Modul nennt Beschriftung und Ziel
 * (z. B. `/werke?neu=1`); der Kern sortiert nach `order` und kennt keine Pfade.
 */
export interface ModuleCreateEntry {
  label: string;
  to: string;
  order: number;
  icon?: ComponentType<SVGProps<SVGSVGElement>>;
}

export interface WebModule {
  id: string;
  title: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  routes: RouteObject[];
  nav?: ModuleNavEntry;
  menu?: { label: string; order: number; group?: string };
  menuItems?: readonly ModuleMenuItem[];
  menuComponent?: ComponentType<{ label: string }>;
  shell?: ShellSlots;
  hub?: ModuleHub;
  /** Optionale Anlege-Aktionen für das Menü „+ Neu“ (siehe `ModuleCreateEntry`). */
  create?: readonly ModuleCreateEntry[];
}

export const modules: readonly WebModule[] = [
  normen,
  team,
  feed,
  coins,
  tafeln,
  planer,
  spielstand,
  werke,
];
