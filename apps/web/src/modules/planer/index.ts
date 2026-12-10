import { Calculator, Factory } from "lucide-react";
import { createElement, lazy, Suspense } from "react";
import type { WebModule } from "../../modules";
import { LoadingState } from "../../ui";

const PlannerPage = lazy(async () => ({
  default: (await import("./planner-page")).PlannerPage,
}));

export const manifest: WebModule = {
  id: "planer",
  title: "Fabrikplaner",
  icon: Factory,
  nav: {
    to: "/planer",
    label: "Fabrikplaner",
    order: 6,
    group: "konstruktion",
  },
  create: [
    { label: "Neuer Plan", to: "/planer?neu=1", order: 20, icon: Calculator },
  ],
  routes: [
    {
      path: "/planer",
      element: createElement(
        Suspense,
        { fallback: createElement(LoadingState) },
        createElement(PlannerPage),
      ),
    },
  ],
};
