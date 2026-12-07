import type { ComponentType, SVGProps } from "react";
import type { RouteObject } from "react-router";

export interface WebModule {
  id: string;
  title: string;
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  routes: RouteObject[];
  menu?: { label: string; order: number };
}

export const modules: readonly WebModule[] = [];
