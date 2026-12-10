import { ClipboardList, FilePlus } from "lucide-react";
import type { WebModule } from "../../modules";
import { NormenHero } from "./components/hero";
import { NormenHubWidget, NormenTileMetric } from "./hub";
import { BoardPage } from "./routes/board-page";
import { DetailPage } from "./routes/detail-page";
import { GeneratorPage } from "./routes/generator-page";
import { ListPage } from "./routes/list-page";

export const manifest: WebModule = {
  id: "normen",
  title: "Normen",
  icon: ClipboardList,
  routes: [
    { path: "/normen", Component: BoardPage },
    { path: "/verzeichnis", Component: ListPage },
    { path: "/neu", Component: GeneratorPage },
    { path: "/norm/:id", Component: DetailPage },
  ],
  menuItems: [
    {
      label: "Normensystem",
      order: 1,
      items: [
        { to: "/normen", label: "Normtafel", end: true },
        { to: "/verzeichnis", label: "Verzeichnis" },
      ],
    },
  ],
  hub: {
    hero: NormenHero,
    widget: NormenHubWidget,
    widgetOrder: 10,
    tileMetric: NormenTileMetric,
  },
  create: [{ label: "Neue Norm", to: "/neu?neu=1", order: 10, icon: FilePlus }],
};
