import { MessageSquare, MessageSquarePlus } from "lucide-react";
import type { WebModule } from "../../modules";
import { FeedHubWidget, FeedTileMetric } from "./hub-widget";
import { FeedPage } from "./routes/feed-page";
import { ThreadPage } from "./routes/thread-page";
import { FeedTafelProvider } from "./tafel";
import { FeedHeaderControl } from "./unread-control";

export const manifest: WebModule = {
  id: "feed",
  title: "Feed",
  icon: MessageSquare,
  create: [
    {
      label: "Neuer Beitrag",
      to: "/feed?neu=1",
      order: 40,
      icon: MessageSquarePlus,
    },
  ],
  routes: [
    { path: "/feed", Component: FeedPage },
    { path: "/feed/:id", Component: ThreadPage },
  ],
  hub: {
    widget: FeedHubWidget,
    widgetOrder: 30,
    widgetSize: "side",
    tileMetric: FeedTileMetric,
    // Kein Navigationseintrag (nur Icon in der Kopfzeile): Kachel direkt nach Normensystem.
    tile: { to: "/feed", order: 1.5 },
  },
  shell: {
    Provider: FeedTafelProvider,
    headerControl: FeedHeaderControl,
    headerControlAlwaysVisible: true,
  },
};
