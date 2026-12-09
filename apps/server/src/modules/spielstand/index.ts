import type { ServerModule } from "../../modules.ts";

export { router } from "./routes.ts";

export const manifest = {
  id: "spielstand",
  subscriptions: {},
} satisfies ServerModule;
