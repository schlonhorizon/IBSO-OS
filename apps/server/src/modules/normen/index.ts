import type { ServerModule } from "../../modules.ts";
import { router } from "./routes.ts";
import { groups, norms, series } from "./schema.ts";
import { seedInitialSeries } from "./service.ts";

export { router, seedInitialSeries };

export const manifest = {
  id: "normen",
  subscriptions: {
    "admin.reset_requested"(event, db) {
      if (event.data.area !== "norms") return;
      db.delete(norms).run();
      db.delete(series).run();
      db.delete(groups).run();
    },
  },
  seed: seedInitialSeries,
} satisfies ServerModule;
