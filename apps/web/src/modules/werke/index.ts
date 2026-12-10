import { Factory } from "lucide-react";
import { createElement } from "react";
import type { WebModule } from "../../modules";
import { WerkDetailPage } from "./detail-page";
import { WerkeListPage } from "./list-page";

export const manifest: WebModule = {
  id: "werke",
  title: "Werksregister",
  icon: Factory,
  nav: { to: "/werke", label: "Werksregister", order: 8 },
  routes: [
    { path: "/werke", element: createElement(WerkeListPage) },
    { path: "/werke/:id", element: createElement(WerkDetailPage) },
  ],
};
