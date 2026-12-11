import { Factory } from "lucide-react";
import { createElement, lazy, Suspense } from "react";
import type { WebModule } from "../../modules";
import { LoadingState } from "../../ui";
import { WerkeHubWidget, WerkeTileMetric } from "./hub";
import { WerkeTafelProvider } from "./info-tafeln";
import { WerkeListPage } from "./list-page";

// Die Detailseite bringt die Spieldaten für die Produktwahl mit und lädt
// deshalb erst beim Öffnen nach, wie der Fabrikplaner.
const WerkDetailPage = lazy(async () => ({
  default: (await import("./detail-page")).WerkDetailPage,
}));

export const manifest: WebModule = {
  id: "werke",
  title: "Werksregister",
  icon: Factory,
  nav: {
    to: "/werke",
    label: "Werksregister",
    order: 8,
    group: "konstruktion",
  },
  create: [
    { label: "Neues Werk", to: "/werke?neu=1", order: 30, icon: Factory },
  ],
  hub: {
    widget: WerkeHubWidget,
    widgetOrder: 30,
    tileMetric: WerkeTileMetric,
  },
  shell: { Provider: WerkeTafelProvider },
  routes: [
    { path: "/werke", element: createElement(WerkeListPage) },
    {
      path: "/werke/:id",
      element: createElement(
        Suspense,
        { fallback: createElement(LoadingState) },
        createElement(WerkDetailPage),
      ),
    },
  ],
};
