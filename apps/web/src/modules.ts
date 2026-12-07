import type { ComponentType, ReactNode, SVGProps } from "react";
import type { RouteObject } from "react-router";
import { manifest as tafeln } from "./modules/tafeln";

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
  shell?: ShellSlots;
}

export const modules: readonly WebModule[] = [tafeln];
