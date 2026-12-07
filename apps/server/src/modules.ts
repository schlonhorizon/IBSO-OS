import type { Hono } from "hono";

export interface ServerModule {
  id: string;
  router: Hono;
  subscriptions: Readonly<
    Record<string, (event: unknown) => void | Promise<void>>
  >;
}

export const modules: readonly ServerModule[] = [];
