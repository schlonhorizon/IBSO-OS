import type { ServerModule } from "../../modules.ts";
import { router } from "./routes.ts";
import { ensureProfileDetails } from "./service.ts";

export { router };

export const manifest = {
  id: "team",
  subscriptions: {},
  seed: ensureProfileDetails,
} satisfies ServerModule;
