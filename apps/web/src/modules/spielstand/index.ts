import { Archive } from "lucide-react";
import { createElement, lazy, Suspense } from "react";
import type { WebModule } from "../../modules";
import { LoadingState } from "../../ui";
import { SpielstandTafelProvider } from "./tafel-beitraege";

const SpielstandHubWidget = lazy(async () => ({
  default: (await import("./hub-widget")).SpielstandHubWidget,
}));
const SpielstandTileMetric = lazy(async () => ({
  default: (await import("./hub-widget")).SpielstandTileMetric,
}));

const SavePage = lazy(async () => ({
  default: (await import("./page")).SavePage,
}));

export const manifest: WebModule = {
  id: "spielstand",
  title: "Spielstand",
  icon: Archive,
  nav: { to: "/spielstand", label: "Spielstand", order: 7 },
  hub: {
    widget: SpielstandHubWidget,
    widgetOrder: 20,
    widgetSize: "wide",
    tileMetric: SpielstandTileMetric,
  },
  shell: { Provider: SpielstandTafelProvider },
  routes: ["/spielstand", "/spielstand/:id"].map((path) => ({
    path,
    element: createElement(
      Suspense,
      { fallback: createElement(LoadingState) },
      createElement(SavePage),
    ),
  })),
};
