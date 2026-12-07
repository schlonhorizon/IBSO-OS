import type { ServerModule } from "../../modules.ts";
import { router } from "./routes.ts";
import { seedInitialSeries } from "./service.ts";

export { router, seedInitialSeries };

export const manifest = {
  id: "normen",
  subscriptions: {},
  seed: seedInitialSeries,
} satisfies ServerModule;
