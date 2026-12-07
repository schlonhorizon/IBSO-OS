import { ClipboardList } from "lucide-react";
import type { WebModule } from "../../modules";
import { BoardPage } from "./routes/board-page";
import { DetailPage } from "./routes/detail-page";
import { GeneratorPage } from "./routes/generator-page";
import { ListPage } from "./routes/list-page";

export const manifest: WebModule = {
  id: "normen",
  title: "Normen",
  icon: ClipboardList,
  routes: [
    { path: "/", Component: BoardPage },
    { path: "/verzeichnis", Component: ListPage },
    { path: "/neu", Component: GeneratorPage },
    { path: "/norm/:id", Component: DetailPage },
  ],
  menu: { label: "Normtafel", order: 1 },
  menuItems: [
    { to: "/", label: "Normtafel", order: 1, end: true },
    { to: "/verzeichnis", label: "Verzeichnis", order: 2 },
    { to: "/neu", label: "+ Neue Norm", order: 90, accent: true },
  ],
};
