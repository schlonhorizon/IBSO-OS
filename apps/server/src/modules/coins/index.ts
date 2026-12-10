import type { ServerModule } from "../../modules.ts";
import { seedCatalog } from "./catalog.ts";
import { router } from "./routes.ts";
import {
  accountState,
  inventory,
  ledger,
  loginEffectClaims,
  visibility,
} from "./schema.ts";
import { processPostTransfer, rewardForEvent } from "./service.ts";

export { router };

export const manifest = {
  id: "coins",
  subscriptions: {
    "admin.reset_requested"(event, db) {
      if (event.data.area !== "coins" && event.data.area !== "all") return;
      db.delete(loginEffectClaims).run();
      db.delete(inventory).run();
      db.delete(accountState).run();
      db.delete(ledger).run();
      db.delete(visibility).run();
    },

    "norm.created": rewardForEvent,
    "werk.commissioned": rewardForEvent,
    "feed.post_created"(event, db) {
      rewardForEvent(event, db);
      processPostTransfer(event, db);
    },
    "feed.reacted": rewardForEvent,
  },
  seed: seedCatalog,
} satisfies ServerModule;
