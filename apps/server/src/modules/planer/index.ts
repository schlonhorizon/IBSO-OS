import type { ServerModule } from "../../modules.ts";

export { router } from "./routes.ts";

export const manifest = {
  id: "planer",
  subscriptions: {},
} satisfies ServerModule;
