import type { ServerModule } from "../../modules.ts";
import { router } from "./routes.ts";

import { posts } from "./schema.ts";

export { router };

export const manifest = {
  id: "feed",
  subscriptions: {
    "admin.reset_requested"(event, db) {
      if (event.data.area !== "feed" && event.data.area !== "all") return;
      db.delete(posts).run();
    },
  },
} satisfies ServerModule;
