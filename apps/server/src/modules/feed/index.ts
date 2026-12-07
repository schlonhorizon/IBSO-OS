import type { ServerModule } from "../../modules.ts";
import { router } from "./routes.ts";

export { router };

export const manifest = {
  id: "feed",
  subscriptions: {},
} satisfies ServerModule;
