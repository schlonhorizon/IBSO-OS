import type { ComponentType, ReactNode, SVGProps } from "react";
import type { RouteObject } from "react-router";
import { manifest as normen } from "./modules/normen";
import { manifest as tafeln } from "./modules/tafeln";

export interface ModuleMenuItem {
  to: string;
  label: string;
  order: number;
  end?: boolean;
  accent?: boolean;
}

export interface ShellProviderProps {
  children: ReactNode;
  availableRoutes: ReadonlySet<string>;
}

export interface ShellSlots {
  Provider?: ComponentType<ShellProviderProps>;
  headerControl?: ComponentType;
  belowHeader?: ComponentType;
  overlay?: ComponentType;
}

export interface WebModule {
  id: string;
  title: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  routes: RouteObject[];
  menu?: { label: string; order: number };
  menuItems?: readonly ModuleMenuItem[];
  shell?: ShellSlots;
}

export const modules: readonly WebModule[] = [normen, tafeln];
