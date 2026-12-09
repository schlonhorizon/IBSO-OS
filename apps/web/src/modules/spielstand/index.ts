import { Archive } from "lucide-react";
import { createElement, lazy, Suspense } from "react";
import type { WebModule } from "../../modules";
import { LoadingState } from "../../ui";

const SavePage = lazy(async () => ({
  default: (await import("./page")).SavePage,
}));

export const manifest: WebModule = {
  id: "spielstand",
  title: "Spielstand",
  icon: Archive,
  nav: { to: "/spielstand", label: "Spielstand", order: 7 },
  routes: ["/spielstand", "/spielstand/:id"].map((path) => ({
    path,
    element: createElement(
      Suspense,
      { fallback: createElement(LoadingState) },
      createElement(SavePage),
    ),
  })),
};
