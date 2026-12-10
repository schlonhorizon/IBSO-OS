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
