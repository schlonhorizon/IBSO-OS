import { z } from "zod";

export type { EventType } from "./events.ts";

export const pingSchema = z.object({
  status: z.literal("ok"),
});

export type Ping = z.infer<typeof pingSchema>;
