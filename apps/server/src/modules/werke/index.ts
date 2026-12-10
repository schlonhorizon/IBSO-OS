import type { ServerModule } from "../../modules.ts";

export { router } from "./routes.ts";

export const manifest = {
  id: "werke",
  subscriptions: {},
} satisfies ServerModule;
