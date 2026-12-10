import { MessageSquare, MessageSquarePlus } from "lucide-react";
import type { WebModule } from "../../modules";
import { FeedPage } from "./routes/feed-page";
import { ThreadPage } from "./routes/thread-page";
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
  shell: { headerControl: FeedHeaderControl, headerControlAlwaysVisible: true },
};
