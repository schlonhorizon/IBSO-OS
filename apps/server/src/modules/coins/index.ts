import type { ServerModule } from "../../modules.ts";
import { seedCatalog } from "./catalog.ts";
import { router } from "./routes.ts";
import { rewardForEvent } from "./service.ts";

export { router };

export const manifest = {
  id: "coins",
  subscriptions: {
    "norm.created": rewardForEvent,
    "feed.post_created": rewardForEvent,
    "feed.reacted": rewardForEvent,
  },
  seed: seedCatalog,
} satisfies ServerModule;
